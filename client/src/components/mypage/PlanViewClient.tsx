'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft, CalendarDays, MapPin, Globe, Lock, Pencil, StickyNote,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { nestApi } from '@/config/api.config';
import { DAY_COLORS } from '@/constants/dayColors';
import Button from '@/components/common/Button';
import PlanExportMenu from '@/components/plans/PlanExportMenu';

interface DayPlanItem {
  dayPlanNum: number;
  planDate: string;
  sortOrder: number;
  placeId: string | null;
  locationName: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  tel: string | null;
  memo?: string | null;
}

interface PlanDetail {
  planNum: number;
  planName: string;
  startDate: string | null;
  endDate: string | null;
  isPublic: number;
  city: { cityName: string; country: string; lat: number; lng: number } | null;
  dayPlans: DayPlanItem[];
  createdAt: string;
}

const DEFAULT_CENTER = { lat: 37.5516, lng: 126.9886 };

function uniqueDates(dayPlans: DayPlanItem[]): string[] {
  return Array.from(new Set(dayPlans.map((d) => d.planDate))).sort();
}

function formatPeriod(start: string | null, end: string | null): string {
  if (!start) return '날짜 미정';
  if (!end || start === end) return start;
  return `${start} ~ ${end}`;
}

// 선택 날짜 장소들을 순서대로 폴리라인으로 연결
function PolylinePath({ path, color }: { path: { lat: number; lng: number }[]; color: string }) {
  const map = useMap();
  useEffect(() => {
    if (!map || path.length < 2) return;
    const polyline = new google.maps.Polyline({
      path,
      strokeColor: color,
      strokeWeight: 3,
      strokeOpacity: 0.7,
      map,
    });
    return () => polyline.setMap(null);
  }, [map, path, color]);
  return null;
}

// 첫 번째 유효 장소로 지도 중심 이동
function MapCenterSetter({ places }: { places: DayPlanItem[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const first = places.find((p) => p.lat && p.lng);
    if (first?.lat && first?.lng) {
      map.panTo({ lat: first.lat, lng: first.lng });
      map.setZoom(13);
    }
  }, [map, places]);
  return null;
}

function PlanViewMap({
  plan,
  selectedDate,
  focusedDayPlanNum,
}: {
  plan: PlanDetail;
  selectedDate: string | null;
  focusedDayPlanNum: number | null;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  // 장소 카드 클릭 시 지도 중심 이동
  useEffect(() => {
    if (!map || focusedDayPlanNum === null) return;
    const place = plan.dayPlans.find((p) => p.dayPlanNum === focusedDayPlanNum);
    if (place?.lat && place?.lng) {
      map.panTo({ lat: place.lat, lng: place.lng });
      map.setZoom(15);
    }
  }, [map, focusedDayPlanNum, plan.dayPlans]);

  const placesForDate = useMemo(
    () =>
      selectedDate
        ? plan.dayPlans.filter((d) => d.planDate === selectedDate && d.lat && d.lng)
        : plan.dayPlans.filter((d) => d.lat && d.lng),
    [plan.dayPlans, selectedDate],
  );

  // 날짜 탭 전환 시 해당 날짜 첫 번째 장소로 지도 이동
  useEffect(() => {
    if (!map || !selectedDate) return;
    const first = placesForDate[0];
    if (first?.lat && first?.lng) {
      map.panTo({ lat: first.lat, lng: first.lng });
      map.setZoom(15);
    }
  }, [map, selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const dates = uniqueDates(plan.dayPlans);
  const dateColorMap = useMemo(
    () => Object.fromEntries(dates.map((d, i) => [d, DAY_COLORS[i % DAY_COLORS.length]])),
    [dates],
  );

  const polylinePath = useMemo(
    () => placesForDate.map((p) => ({ lat: p.lat!, lng: p.lng! })),
    [placesForDate],
  );

  if (!mapsLib) return <div className="w-full h-full bg-gray-100 dark:bg-[#2c2c2e] animate-pulse rounded-2xl" />;

  const activeColor = selectedDate ? dateColorMap[selectedDate] : DAY_COLORS[0];

  return (
    <Map
      defaultCenter={DEFAULT_CENTER}
      defaultZoom={12}
      disableDefaultUI={false}
      gestureHandling="greedy"
      className="w-full h-full rounded-2xl"
      mapId={process.env.NEXT_PUBLIC_GOOGLE_MAPS_ID}
    >
      <MapCenterSetter places={plan.dayPlans} />
      <PolylinePath path={polylinePath} color={activeColor} />

      {placesForDate.map((place, idx) => {
        const color = dateColorMap[place.planDate];
        return (
          <AdvancedMarker
            key={place.dayPlanNum}
            position={{ lat: place.lat!, lng: place.lng! }}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-md border-2 border-white cursor-pointer hover:scale-110 transition-transform"
              style={{ background: color }}
            >
              {idx + 1}
            </div>
          </AdvancedMarker>
        );
      })}

    </Map>
  );
}

const PlanViewClient = ({ planNum }: { planNum: number }) => {
  const router = useRouter();
  const { show } = useSnackbar();
  const { token } = useAuthStore();

  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [focusedDayPlanNum, setFocusedDayPlanNum] = useState<number | null>(null);

  useEffect(() => {
    if (!token) {
      router.replace('/login');
      return;
    }
    nestApi
      .get<PlanDetail>(`/plan/${planNum}`)
      .then((res) => {
        setPlan(res.data);
        const dates = uniqueDates(res.data.dayPlans);
        if (dates.length > 0) setSelectedDate(dates[0]);
      })
      .catch(() => {
        show('일정을 불러오지 못했습니다', 'error');
        router.replace('/mypage');
      })
      .finally(() => setIsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, planNum]);

  if (!token) return null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#1c1c1e]">
        <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col gap-6">
          <div className="skeleton h-8 w-48 rounded-xl" />
          <div className="grid lg:grid-cols-5 gap-5">
            <div className="lg:col-span-3 skeleton h-[420px] lg:h-[calc(100dvh-14rem)] lg:min-h-[520px] rounded-2xl" />
            <div className="lg:col-span-2 flex flex-col gap-3">
              <div className="skeleton h-8 rounded-xl" />
              <div className="skeleton h-20 rounded-2xl" />
              <div className="skeleton h-20 rounded-2xl" />
              <div className="skeleton h-20 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!plan) return null;

  const dates = uniqueDates(plan.dayPlans);
  const placesForDate = selectedDate
    ? plan.dayPlans.filter((d) => d.planDate === selectedDate && d.placeId !== null)
    : plan.dayPlans.filter((d) => d.placeId !== null);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#1c1c1e]">
      <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!}>
        <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col gap-6">

          {/* 헤더 */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <button
                type="button"
                onClick={() => router.back()}
                aria-label="뒤로 가기"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-white dark:hover:bg-white/8 border border-gray-200 dark:border-white/8 transition-colors cursor-pointer"
              >
                <ArrowLeft size={16} />
              </button>
              <div className="min-w-0">
                <h1 className="text-2xl font-extrabold tracking-tight text-[#0f172a] dark:text-white break-keep [overflow-wrap:anywhere]">{plan.planName}</h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-[#0f172a]/65 dark:text-white/55 [&>span]:whitespace-nowrap">
                  {plan.city && (
                    <span className="flex items-center gap-1">
                      <MapPin size={11} />
                      {plan.city.cityName}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <CalendarDays size={11} />
                    {formatPeriod(plan.startDate, plan.endDate)}
                  </span>
                  <span
                    className={`flex items-center gap-1 font-semibold
                      ${plan.isPublic
                        ? 'text-[#2563EB] dark:text-[#60A5FA]'
                        : 'text-gray-500 dark:text-white/55'
                      }`}
                  >
                    {plan.isPublic ? <Globe size={11} /> : <Lock size={11} />}
                    {plan.isPublic ? '공개' : '비공개'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
            <PlanExportMenu plan={plan} offline={false} />
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                const base = `/plan?edit=${plan.planNum}`;
                const cityParams = plan.city ? `&lat=${plan.city.lat}&lng=${plan.city.lng}` : '';
                router.push(base + cityParams);
              }}
              className="flex items-center gap-1.5 flex-shrink-0"
            >
              <Pencil size={13} />
              편집
            </Button>
            </div>
          </div>

          {/* 지도 + 일정 리스트 */}
          {/* 데스크톱 — 지도·목록이 화면 높이를 채운다(헤더·제목 영역 약 14rem 제외). 예전엔 480px 고정이라 큰 화면에서 아래가 비었다 */}
          <div className="grid lg:grid-cols-5 gap-5 lg:h-[calc(100dvh-14rem)] lg:min-h-[520px]">

            {/* 지도 */}
            <div className="lg:col-span-3 h-[420px] lg:h-full rounded-2xl overflow-hidden border border-gray-200 dark:border-white/8 shadow-sm">
              <PlanViewMap
                plan={plan}
                selectedDate={selectedDate}
                focusedDayPlanNum={focusedDayPlanNum}
              />
            </div>

            {/* 일정 리스트 */}
            <div className="lg:col-span-2 flex flex-col gap-3 lg:min-h-0">
              {/* 날짜 탭 */}
              {dates.length > 1 && (
                <div className="flex gap-1.5 flex-wrap">
                  {dates.map((date, i) => (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      aria-pressed={selectedDate === date}
                      className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border
                        ${selectedDate === date
                          ? 'bg-[#0f172a] text-white border-[#0f172a] dark:bg-white dark:text-[#0f172a] dark:border-white'
                          : 'bg-white dark:bg-[#2c2c2e] text-gray-500 dark:text-white/55 border-gray-200 dark:border-white/8 hover:border-gray-300'
                        }`}
                    >
                      {/* 일자 색은 지도 핀과 맞추는 정보 — 점으로만 보여 글자 대비를 해치지 않는다 */}
                      <span className="w-2 h-2 rounded-full" style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} aria-hidden />
                      Day {i + 1} <span className="font-normal tabular-nums">{date.slice(5).replace('-', '.')}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* 장소 목록 */}
              <div className="flex flex-col gap-2 max-h-[420px] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-y-auto pr-1">
                {placesForDate.length === 0 && (
                  <div className="py-12 flex flex-col items-center gap-2 text-gray-500 dark:text-white/55">
                    <MapPin size={28} strokeWidth={1.5} />
                    <span className="text-xs">등록된 장소가 없습니다</span>
                  </div>
                )}
                {placesForDate.map((place, idx) => {
                  const dateIdx = dates.indexOf(place.planDate);
                  const color = DAY_COLORS[dateIdx % DAY_COLORS.length];
                  return (
                    <button
                      type="button"
                      key={place.dayPlanNum}
                      disabled={!(place.lat && place.lng)}
                      aria-pressed={focusedDayPlanNum === place.dayPlanNum}
                      onClick={() => setFocusedDayPlanNum(place.dayPlanNum)}
                      className={`w-full text-left flex gap-3 bg-white dark:bg-[#2c2c2e] rounded-2xl p-3.5 border shadow-sm transition-surface
                        ${place.lat && place.lng ? 'cursor-pointer hover:shadow-md' : ''}
                      `}
                      style={{
                        borderColor: focusedDayPlanNum === place.dayPlanNum ? color : undefined,
                        borderWidth: focusedDayPlanNum === place.dayPlanNum ? 2 : 1,
                      }}
                    >
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 shadow-sm"
                        style={{ background: color }}
                      >
                        {idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-gray-800 dark:text-white/85 line-clamp-1">
                          {place.locationName ?? '장소'}
                        </p>
                        {place.address && (
                          <p className="select-text text-xs text-gray-500 dark:text-white/55 line-clamp-1 mt-0.5">
                            {place.address}
                          </p>
                        )}
                        {place.memo && (
                          <p className="select-text mt-1.5 flex items-start gap-1 rounded-lg bg-amber-50 dark:bg-amber-400/10 px-2 py-1 text-xs leading-relaxed text-amber-900 dark:text-amber-100 whitespace-pre-wrap wrap-anywhere">
                            <StickyNote size={11} className="mt-[3px] shrink-0" aria-hidden />
                            {place.memo}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </APIProvider>
    </div>
  );
};

export default PlanViewClient;
