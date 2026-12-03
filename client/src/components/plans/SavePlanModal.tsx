'use client';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { X, Save, Globe, Lock, MapPin, PenLine, LogIn, Search, Check, ChevronDown } from 'lucide-react';
import Button from '@/components/common/Button';
import ModalOverlay from '@/components/common/ModalOverlay';
import { nestApi } from '@/config/api.config';
import usePlanStore, { DayPlan } from '@/store/usePlanStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { useAuthStore } from '@/store/useAuthStore';

interface CityOption {
  cityNum: number;
  cityName: string;
  country: string;
}

// 저장된 일정 정보 — 저장 뒤에도 편집 화면에 머무르며 다음 저장을 수정(PUT)으로 이어 가는 데 쓴다
export interface SavedPlanMeta {
  planNum: number;
  planName: string;
  isPublic: boolean;
  cityNum: number | null;
}

interface SavePlanModalProps {
  onClose: () => void;
  onSaved: (meta: SavedPlanMeta) => void;
}

// POST·PUT /plan/.../full 응답 중 쓰는 부분 — 직접 입력한 새 도시는 서버가 만든 cityNum을 여기서 받는다
type SavePlanResponse = { planNum: number; city?: { cityNum: number } | null };

// Zustand DayPlan 배열을 서버 SavePlanDto.dayPlans 형태로 변환
function buildDayPlanItems(dayPlans: DayPlan[]) {
  return dayPlans.flatMap((day) =>
    day.places.map((place, index) => ({
      planDate: day.date,
      sortOrder: index,
      placeId: place.place_id,
      // DB varchar(50) 제한 — 초과 시 잘라냄
      locationName: place.name.slice(0, 50),
      // DB varchar(100) 제한
      address: place.formatted_address?.slice(0, 100) ?? null,
      lat: place.location.lat,
      lng: place.location.lng,
      // DB varchar(20) 제한
      tel: place.phone?.slice(0, 20) ?? null,
      memo: place.memo || null,
    })),
  );
}

const SavePlanModal = ({ onClose, onSaved }: SavePlanModalProps) => {
  const dayPlans        = usePlanStore((s) => s.dayPlans);
  const currentPlanNum  = usePlanStore((s) => s.currentPlanNum);
  const currentPlanName = usePlanStore((s) => s.currentPlanName);
  const currentIsPublic = usePlanStore((s) => s.currentIsPublic);
  const currentCityNum  = usePlanStore((s) => s.currentCityNum);
  // 직접 입력한 도시의 좌표로 사용 — 사용자가 지도에서 탐색 중인 위치
  const currentLatLng   = usePlanStore((s) => s.currentLatLng);
  const { show } = useSnackbar();
  const token  = useAuthStore((s) => s.token);
  const router = useRouter();

  const [showLoginPrompt, setShowLoginPrompt] = useState(false);

  const isEditMode = currentPlanNum !== null;
  const [planName, setPlanName]   = useState(currentPlanName ?? '');
  const [isPublic, setIsPublic]   = useState(currentIsPublic);
  // 수정 모드에서 기존 도시 값으로 초기화 — null이면 "선택 안 함"
  const [cityNum, setCityNum]     = useState<number | null>(currentCityNum);
  const [cities, setCities]       = useState<CityOption[]>([]);
  // 직접 입력 모드 — DB에 없는 도시를 새로 등록할 때 사용
  const [isCustomCity, setIsCustomCity] = useState(false);
  const [customCityName, setCustomCityName] = useState('');
  const [customCountry, setCustomCountry]   = useState('');
  const [isSaving, setIsSaving]   = useState(false);
  // 도시 드롭다운 — 검색으로 필터링하는 커스텀 셀렉트 (native select는 목록이 길면 보기 불편)
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const cityDropdownRef = useRef<HTMLDivElement>(null);

  // 도시 목록 로드
  useEffect(() => {
    nestApi.get<CityOption[]>('/city').then((res) => setCities(res.data)).catch(() => {});
  }, []);

  // 드롭다운 바깥 클릭 시 닫기
  useEffect(() => {
    if (!cityDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(e.target as Node)) {
        setCityDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [cityDropdownOpen]);

  // 검색어로 필터링된 도시 목록
  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) => c.cityName.toLowerCase().includes(q) || c.country.toLowerCase().includes(q),
    );
  }, [cities, citySearch]);

  const selectedCity = cities.find((c) => c.cityNum === cityNum) ?? null;

  // 모드 전환 시 기존 선택값 초기화
  const handleToggleCustomCity = () => {
    setIsCustomCity((v) => !v);
    setCityNum(null);
    setCustomCityName('');
    setCustomCountry('');
  };

  const sortedDates = dayPlans.map((d) => d.date).sort();
  const startDate   = sortedDates[0];
  const endDate     = sortedDates[sortedDates.length - 1];

  const handleSave = async () => {
    if (!token) {
      setShowLoginPrompt(true);
      return;
    }
    if (!planName.trim()) {
      show('일정 이름을 입력해주세요', 'warning');
      return;
    }
    setIsSaving(true);
    try {
      const cityPayload = isCustomCity
        ? (customCityName.trim() && customCountry.trim()
            ? {
                cityName: customCityName.trim().slice(0, 50),
                country: customCountry.trim().slice(0, 50),
                // 현재 맵 중심 좌표를 도시 좌표로 사용
                ...(currentLatLng && { cityLat: currentLatLng.lat, cityLng: currentLatLng.lng }),
              }
            : {})
        : (cityNum !== null ? { cityNum } : {});

      const body = {
        planName: planName.trim(),
        startDate,
        endDate,
        isPublic,
        ...cityPayload,
        dayPlans: buildDayPlanItems(dayPlans),
      };

      const res = isEditMode
        ? await nestApi.put<SavePlanResponse>(`/plan/${currentPlanNum}/full`, body)
        : await nestApi.post<SavePlanResponse>('/plan/full', body);
      show(isEditMode ? '일정이 수정되었습니다!' : '일정이 저장되었습니다!', 'success');
      onSaved({
        planNum: res.data.planNum,
        planName: body.planName,
        isPublic,
        // 응답에 도시가 없으면 고른 값 유지 — null로 두면 다음 저장 때 도시가 지워진다
        cityNum: res.data.city?.cityNum ?? cityNum,
      });
    } catch {
      show(`${isEditMode ? '수정' : '저장'}에 실패했습니다. 다시 시도해주세요.`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // 슬롯(호텔·공항)은 장소 수에서 제외 — 사용자가 직접 추가한 관광지 수만 표시
  const totalPlaces = dayPlans.reduce((acc, d) => acc + d.places.filter((p) => !p.slotType).length, 0);

  return (
    <ModalOverlay
      label={showLoginPrompt ? '로그인 필요' : isEditMode ? '일정 수정' : '일정 저장'}
      onClose={onClose}
    >
      <div
        className="bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl p-6 w-full max-w-80 max-h-full overflow-y-auto flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 로그인 안내 화면 */}
        {showLoginPrompt ? (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 dark:text-white/90">로그인 필요</h2>
              <button
                onClick={onClose}
                aria-label="닫기"
            className="p-1 rounded-lg text-gray-500 dark:text-white/55 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/8 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="w-12 h-12 rounded-full bg-[#EFF6FF] dark:bg-[#60A5FA]/10 flex items-center justify-center">
                <LogIn size={22} className="text-[#2563EB] dark:text-[#60A5FA]" />
              </div>
              <p className="text-sm text-center text-gray-600 dark:text-white/60 leading-relaxed">
                일정을 저장하려면 로그인이 필요합니다.<br />
                로그인 페이지로 이동할까요?
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="ghost" onClick={onClose} className="flex-1">
                취소
              </Button>
              <Button
                variant="primary"
                onClick={() => router.push('/login')}
                className="flex-1 flex items-center justify-center gap-1.5"
              >
                <LogIn size={14} />
                로그인하기
              </Button>
            </div>
          </>
        ) : (
          <>
        {/* 헤더 */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-gray-900 dark:text-white/90">
            {isEditMode ? '일정 수정' : '일정 저장'}
          </h2>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="p-1 rounded-lg text-gray-500 dark:text-white/55 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* 요약 */}
        <div className="text-xs text-gray-500 dark:text-white/55">
          {dayPlans.length}일 · 장소 {totalPlaces}개
          {startDate && (
            <span className="ml-1">· {startDate} ~ {endDate}</span>
          )}
        </div>

        {/* 이름 입력 */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-600 dark:text-white/50">
            일정 이름
          </label>
          <input
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSave()}
            placeholder="예: 도쿄 3박 4일 여행"
            maxLength={45}
            autoFocus
            className="px-3 py-2 text-sm border border-gray-200 dark:border-white/10 rounded-xl outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#DBEAFE] dark:focus:ring-[#2563EB]/20 transition-surface bg-white dark:bg-white/5 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/55"
          />
        </div>

        {/* 도시 선택 */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-gray-600 dark:text-white/50 flex items-center gap-1">
              <MapPin size={11} />
              도시 <span className="font-normal text-gray-500 dark:text-white/55">(선택)</span>
            </label>
            {/* 직접 입력 토글 */}
            <button
              onClick={handleToggleCustomCity}
              className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg transition-colors cursor-pointer
                ${isCustomCity
                  ? 'bg-[#EFF6FF] dark:bg-[#60A5FA]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-gray-500 dark:text-white/55 hover:text-gray-600 dark:hover:text-white/50'
                }`}
            >
              <PenLine size={10} />
              직접 입력
            </button>
          </div>

          {isCustomCity ? (
            /* 직접 입력 — DB에 없는 도시 등록 */
            <div className="flex flex-col gap-2">
              <input
                value={customCityName}
                onChange={(e) => setCustomCityName(e.target.value)}
                placeholder="도시명 (예: 나고야)"
                maxLength={50}
                className="px-3 py-2 text-sm border border-gray-200 dark:border-white/10 rounded-xl outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#DBEAFE] dark:focus:ring-[#2563EB]/20 transition-surface bg-white dark:bg-white/5 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/55"
              />
              <input
                value={customCountry}
                onChange={(e) => setCustomCountry(e.target.value)}
                placeholder="국가명 (예: 일본)"
                maxLength={50}
                className="px-3 py-2 text-sm border border-gray-200 dark:border-white/10 rounded-xl outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#DBEAFE] dark:focus:ring-[#2563EB]/20 transition-surface bg-white dark:bg-white/5 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/55"
              />
            </div>
          ) : (
            /* 기존 도시 선택 — 검색 가능한 커스텀 드롭다운 */
            <div
              ref={cityDropdownRef}
              className="relative"
              onKeyDown={(e) => {
                // 목록만 닫는다 — preventDefault로 표시해 ModalOverlay가 모달까지 닫지 않게 한다
                if (e.key === 'Escape' && cityDropdownOpen && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  setCityDropdownOpen(false);
                  // 검색창이 사라지며 포커스를 잃지 않게 목록을 연 버튼으로 돌려준다
                  cityDropdownRef.current?.querySelector('button')?.focus();
                }
              }}
            >
              <button
                type="button"
                onClick={() => setCityDropdownOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm border border-gray-200 dark:border-white/10 rounded-xl outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#DBEAFE] dark:focus:ring-[#2563EB]/20 transition-surface bg-white dark:bg-[#1c1c1e] cursor-pointer"
              >
                <span className={selectedCity ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-white/55'}>
                  {selectedCity ? `${selectedCity.cityName} · ${selectedCity.country}` : '선택 안 함'}
                </span>
                <ChevronDown
                  size={14}
                  className={`text-gray-500 dark:text-white/55 transition-transform ${cityDropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {cityDropdownOpen && (
                <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white dark:bg-[#2c2c2e] border border-gray-200 dark:border-white/10 rounded-xl shadow-xl overflow-hidden">
                  {/* 검색 입력 */}
                  <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 dark:border-white/8">
                    <Search size={13} className="text-gray-500 dark:text-white/55 flex-shrink-0" />
                    <input
                      autoFocus
                      value={citySearch}
                      onChange={(e) => setCitySearch(e.target.value)}
                      placeholder="도시·국가 검색"
                      className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none"
                    />
                  </div>

                  {/* 옵션 목록 */}
                  <ul className="max-h-52 overflow-y-auto py-1">
                    {/* 선택 안 함 */}
                    <li>
                      <button
                        type="button"
                        onClick={() => { setCityNum(null); setCityDropdownOpen(false); setCitySearch(''); }}
                        className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-500 dark:text-white/55 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        선택 안 함
                        {cityNum === null && <Check size={14} className="text-[#2563EB] dark:text-[#60A5FA]" />}
                      </button>
                    </li>
                    {filteredCities.map((city) => (
                      <li key={city.cityNum}>
                        <button
                          type="button"
                          onClick={() => { setCityNum(city.cityNum); setCityDropdownOpen(false); setCitySearch(''); }}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-gray-900 dark:text-white/90 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors cursor-pointer text-left"
                        >
                          <span className="truncate">
                            {city.cityName} <span className="text-gray-500 dark:text-white/55">· {city.country}</span>
                          </span>
                          {cityNum === city.cityNum && <Check size={14} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />}
                        </button>
                      </li>
                    ))}
                    {filteredCities.length === 0 && (
                      <li className="px-3 py-3 text-sm text-center text-gray-500 dark:text-white/55">
                        검색 결과가 없습니다
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 공개 여부 토글 */}
        <button
          onClick={() => setIsPublic((v) => !v)}
          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors cursor-pointer text-sm
            ${isPublic
              ? 'border-[#2563EB]/40 dark:border-[#60A5FA]/50 bg-[#EFF6FF] dark:bg-[#60A5FA]/10 text-[#2563EB] dark:text-[#60A5FA]'
              : 'border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-gray-500 dark:text-white/55'
            }`}
        >
          {isPublic ? <Globe size={15} /> : <Lock size={15} />}
          <span className="font-medium">{isPublic ? '공개' : '비공개'}</span>
          <span className="ml-auto text-xs opacity-60">
            {isPublic ? '커뮤니티에 공유됩니다' : '나만 볼 수 있습니다'}
          </span>
        </button>

        {/* 버튼 */}
        <div className="flex gap-2 pt-1">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            취소
          </Button>
          <Button
            variant="primary"
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 flex items-center justify-center gap-1.5"
          >
            {isSaving ? (
              <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <Save size={14} />
            )}
            {isSaving ? (isEditMode ? '수정 중...' : '저장 중...') : (isEditMode ? '수정 완료' : '저장')}
          </Button>
        </div>
          </>
        )}
      </div>
    </ModalOverlay>
  );
};

export default SavePlanModal;
