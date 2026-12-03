"use client"
import { usePlaceSearch } from '@/hook/usePlaceSearch';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore'
import { getDayColor } from '@/constants/dayColors'
import { bareCityName } from './setup/dayCityAssign'
import { AdvancedMarker, APIProvider, InfoWindow, Map, useMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import { Search } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { useTheme } from '@/components/common/ThemeProvider'

const DEFAULT_CENTER = { lat: 37.5516, lng: 126.9886 };

// 마커 크기 계산 상수 — zoom 15 기준 32px, 1레벨당 ±4px, 범위 16~56px
const MARKER_SIZE_BASE = 32;
const MARKER_SIZE_MIN = 16;
const MARKER_SIZE_MAX = 56;
const MARKER_SIZE_PER_ZOOM = 4;
const MARKER_ZOOM_BASE = 15;
// 마커 폰트 — 크기 대비 비율 0.42, 최솟값 10px (너무 작으면 터치 영역 가독성 저하)
const MARKER_FONT_RATIO = 0.42;
const MARKER_FONT_MIN = 10;
// 마커 테두리 — 크기 ÷ 16을 두께로 사용, 최솟값 2px
const MARKER_BORDER_DIVISOR = 16;
const MARKER_BORDER_MIN = 2;

function zoomToMarkerSize(zoom: number): number {
  return Math.min(MARKER_SIZE_MAX, Math.max(MARKER_SIZE_MIN, MARKER_SIZE_BASE + (zoom - MARKER_ZOOM_BASE) * MARKER_SIZE_PER_ZOOM));
}

// 테마 변경 시 colorScheme prop 대신 imperative API로 적용 — prop 변경 시 Map 리마운트(위치 초기화) 방지
const ThemeApplier = ({ theme }: { theme: string }) => {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.setOptions({ colorScheme: theme === 'dark' ? 'DARK' : 'LIGHT' });
  }, [map, theme]);
  return null;
};

// Map 내부에서 zoom_changed 를 구독하고 콜백으로 전달
const ZoomTracker = ({ onZoomChange }: { onZoomChange: (zoom: number) => void }) => {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('zoom_changed', () => {
      onZoomChange(map.getZoom() ?? 15);
    });
    return () => listener.remove();
  }, [map, onZoomChange]);
  return null;
};

const PolylinePath = ({ path, color = "#4F46E5" }: { path: { lat: number; lng: number }[], color?: string }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || path.length < 2) return;
    const polyline = new google.maps.Polyline({
      path, strokeColor: color, strokeWeight: 3, strokeOpacity: 0.8, map,
    });
    return () => polyline.setMap(null);
  }, [map, path, color]);
  return null;
};

// 도시 하나가 화면에 들어오는 줌 — 도시 진입·Day 탭의 도시 이동 공용
const CITY_ZOOM = 13;

const MapHandler = ({ initialCenter, initialQuery }: { initialCenter?: { lat: number; lng: number } | null; initialQuery?: string | null }) => {
  const map          = useMap();
  const placeLib     = useMapsLibrary('places');
  const searchParams = usePlanStore((s) => s.searchParams);
  const searchRequestId = usePlanStore((s) => s.searchRequestId);
  const searchTypes  = usePlanStore((s) => s.searchTypes);
  const searchTrigger   = usePlanStore((s) => s.searchTrigger);
  const categoryTrigger = usePlanStore((s) => s.categoryTrigger);
  const loadMoreTrigger = usePlanStore((s) => s.loadMoreTrigger);
  const selectedPlace = usePlanStore((s) => s.selectedPlace);
  const detailPlace   = usePlanStore((s) => s.detailPlace);
  const setDetailPlace    = usePlanStore((s) => s.setDetailPlace);
  const setSelectedPlace  = usePlanStore((s) => s.setSelectedPlace);
  const setShowAreaSearch = usePlanStore((s) => s.setShowAreaSearch);
  const setCurrentLatLng  = usePlanStore((s) => s.setCurrentLatLng);
  const selectedDate      = usePlanStore((s) => s.selectedDate);
  const dayCities         = usePlanStore((s) => s.dayCities);
  const tripCities        = usePlanStore((s) => s.tripCities);
  // 지금 지도가 보여 주는 도시 — 대표 도시로 열거나 옮길 때(아래 initialCenter effect)와 Day 탭으로 옮길 때 갱신.
  // 같은 도시의 다른 날로 바꿀 땐 움직이지 않는다
  const shownCityRef = useRef<string | null>(null);

  const { search, loadMore, getLastQuery } = usePlaceSearch(placeLib, map);
  const searchRef   = useRef(search);
  const loadMoreRef = useRef(loadMore);

  const DEFAULT_TYPES = ['tourist', 'restaurant', 'cafe'] as const;
  const activeTypes = searchTypes.length > 0 ? searchTypes : [...DEFAULT_TYPES];

  useEffect(() => { searchRef.current = search; }, [search]);
  useEffect(() => { loadMoreRef.current = loadMore; }, [loadMore]);

  // 도시 진입 시 지도 중심 + 줌 설정 — defaultZoom은 마운트 시 1회만 적용되므로 imperative로 처리
  useEffect(() => {
    if (!map || !initialCenter) return;
    map.setCenter(initialCenter);
    map.setZoom(CITY_ZOOM);
    // 대표 도시로 옮겼으니 '지금 보이는 도시'도 맞춘다 — initialQuery가 곧 대표 도시 이름이다
    shownCityRef.current = initialQuery ?? null;
  }, [map, initialCenter, initialQuery]);

  // 여러 도시 여행 — Day 탭을 바꿔 그날 도시가 지금 보이는 도시와 다르면 그 도시로 옮긴다.
  // 좌표는 여행 설정에서 고른 도시(tripCities)에서 찾는다. 좌표가 없는 도시(챗봇이 정한 이름만 있는 경우)는 옮기지 않는다
  useEffect(() => {
    if (!map) return;
    const raw = dayCities[selectedDate];
    if (!raw) return;
    const name = bareCityName(raw);
    if (name === shownCityRef.current) return;
    const target = tripCities.find((c) => c.name === name);
    if (target?.lat == null || target.lng == null) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    map.setZoom(CITY_ZOOM);
    shownCityRef.current = name;
  }, [map, selectedDate, dayCities, tripCities]);

  // 텍스트 검색 — searchParams 변경 또는 map/placeLib 준비 완료 시 실행
  // map·placeLib이 searchParams보다 늦게 로드되는 경우(도시 진입 자동검색)를 모두 처리하기 위해 두 deps를 함께 감시
  useEffect(() => {
    if (!searchParams || !map || !placeLib) return;
    setShowAreaSearch(false);
    // 새 검색 시 이전 selectedPlace 초기화 — 이전 장소로 panTo 재실행 방지
    setSelectedPlace(null);
    // 도시 진입 자동검색(searchParams === initialQuery)만 cityCenter restriction 적용 — 사용자 직접 입력은 전 세계 대상
    const cityCenter = searchParams === initialQuery ? initialCenter : null;
    searchRef.current(searchParams, activeTypes, true, cityCenter);
    // activeTypes/setShowAreaSearch/setSelectedPlace는 searchRef로 최신값을 읽으므로 deps 불필요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchRequestId, map, placeLib]);

  // "이 지역 검색" 버튼 클릭 → searchTrigger 증가 → 여기서 실제 검색 실행
  useEffect(() => {
    if (!searchTrigger) return;
    // 이전 selectedPlace 초기화 — 검색 후 이전 장소로 panTo 재실행 방지
    setSelectedPlace(null);
    searchRef.current('', activeTypes, false);
    // activeTypes/setSelectedPlace는 searchRef 경유로 최신값을 읽으므로 deps 불필요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTrigger]);

  // 카테고리 칩 선택 → 직전 검색 맥락을 유지한 채 재검색
  useEffect(() => {
    if (!categoryTrigger) return;
    setSelectedPlace(null);
    const lastQuery = getLastQuery();
    if (lastQuery) {
      const cityCenter = lastQuery === initialQuery ? initialCenter : null;
      searchRef.current(lastQuery, activeTypes, true, cityCenter);
    } else {
      searchRef.current('', activeTypes, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryTrigger]);

  // SearchContainer 스크롤 끝 → loadMoreTrigger 증가 → 버퍼에서 다음 20개 추가
  useEffect(() => {
    if (!loadMoreTrigger) return;
    loadMoreRef.current();
  }, [loadMoreTrigger]);

  // 위치보기 panTo
  useEffect(() => {
    if (!map || !selectedPlace) return;
    map.panTo(selectedPlace.location);
  }, [selectedPlace, map]);

  // 지도 드래그/줌 시 "이 지역 검색" 버튼 표시 — idle 자동검색 제거
  // isPanning 체크 제거: idle 자동검색이 없으므로 프로그래매틱 이동 여부와 무관하게 버튼 표시해도 됨
  // Zustand setter는 참조 안정적 — map 변경 시에만 리스너 재등록 필요
  useEffect(() => {
    if (!map) return;

    const showButton = () => setShowAreaSearch(true);
    // idle 시점에 현재 맵 중심 좌표를 스토어에 동기화 — 직접 입력 도시 저장 시 좌표로 사용
    const syncCenter = () => {
      const center = map.getCenter();
      if (center) setCurrentLatLng({ lat: center.lat(), lng: center.lng() });
    };

    const dragListener = map.addListener('dragend', showButton);
    const zoomListener = map.addListener('zoom_changed', showButton);
    const idleListener = map.addListener('idle', syncCenter);

    return () => {
      dragListener.remove();
      zoomListener.remove();
      idleListener.remove();
    };
  }, [map, setShowAreaSearch, setCurrentLatLng]);

  // 상세 패널 열릴 때 Enterprise 필드 별도 조회 (Basic SKU로 검색 → 상세 열 때 1회만 호출)
  // weekdayDescriptions === undefined → 아직 미조회 / null → 조회했지만 데이터 없음
  useEffect(() => {
    if (!detailPlace || !placeLib) return;
    if (detailPlace.weekdayDescriptions !== undefined) return;

    const fetchDetails = async () => {
      try {
        const place = new google.maps.places.Place({ id: detailPlace.place_id });
        await place.fetchFields({ fields: ['regularOpeningHours', 'nationalPhoneNumber', 'websiteURI', 'photos'] });
        // photos[0] 1장만 사용 — maxWidth 600으로 적정 해상도 요청
        const photoUrl = place.photos?.[0]?.getURI({ maxWidth: 600 }) ?? null;
        setDetailPlace({
          ...detailPlace,
          openNow: null,
          weekdayDescriptions: place.regularOpeningHours?.weekdayDescriptions ?? null,
          phone: place.nationalPhoneNumber ?? null,
          website: place.websiteURI ?? null,
          photoUrl,
        });
      } catch (err) {
        console.error('Place details fetch 실패', err);
      }
    };

    fetchDetails();
    // place_id 변경 시에만 실행 — detailPlace 전체를 deps에 넣으면 setDetailPlace 후 루프 발생
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailPlace?.place_id, placeLib, setDetailPlace]);

  return null;
};

// 미리보기 장소가 생기면 지도를 그 범위로 이동 — 핀 1개면 panTo, 여러 개면 fitBounds
const PreviewFocuser = ({ places }: { places: GooglePlace[] }) => {
  const map = useMap();
  // place_id 목록이 바뀔 때만 이동 — places 배열 참조 변경마다 재실행 방지
  const key = places.map((p) => p.place_id).join(',');
  useEffect(() => {
    if (!map || places.length === 0) return;
    if (places.length === 1) {
      map.panTo(places[0].location);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    places.forEach((p) => bounds.extend(p.location));
    map.fitBounds(bounds, 80);
    // key로 동일 미리보기 세트의 재실행을 막으므로 places·map만 의존
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
};

// 마커 클릭 시 지도 위에 뜨는 미니 카드
const MarkerInfoCard = ({
  place, color, index, onClose, onDetail,
}: {
  place: GooglePlace;
  color: string;
  index: number;
  onClose: () => void;
  onDetail: () => void;
}) => (
  <InfoWindow position={place.location} onCloseClick={onClose}>
    <div className="font-sans" style={{ minWidth: 180, maxWidth: 220 }}>
      <div style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: color, color: 'white',
        borderRadius: 20, padding: '2px 10px',
        fontSize: 12, fontWeight: 'bold', marginBottom: 8,
      }}>
        {index + 1}
      </div>
      <div className="select-text" style={{ fontWeight: 700, fontSize: 13, color: '#1a1a1a', marginBottom: 2 }}>
        {place.name}
      </div>
      {place.rating && (
        <div style={{ fontSize: 12, color: '#f59e0b', marginBottom: 6 }}>
          ★ {place.rating}
          <span style={{ color: '#9ca3af', marginLeft: 4 }}>
            ({place.user_ratings_total?.toLocaleString() ?? 0})
          </span>
        </div>
      )}
      <button
        onClick={onDetail}
        style={{
          width: '100%', padding: '6px 0',
          background: '#2563EB', color: 'white',
          border: 'none', borderRadius: 8,
          fontSize: 12, fontWeight: 600, cursor: 'pointer',
        }}
      >
        자세히보기
      </button>
    </div>
  </InfoWindow>
);

const MapContainer = ({ initialCenter, initialQuery }: { initialCenter?: { lat: number; lng: number } | null; initialQuery?: string | null }) => {
  const { theme } = useTheme();
  const selectedPlace      = usePlanStore((s) => s.selectedPlace);
  const previewPlaces      = usePlanStore((s) => s.previewPlaces);
  const dayPlans           = usePlanStore((s) => s.dayPlans);
  const selectedDate       = usePlanStore((s) => s.selectedDate);
  const setDetailPlace     = usePlanStore((s) => s.setDetailPlace);
  const showAreaSearch     = usePlanStore((s) => s.showAreaSearch);
  const setShowAreaSearch  = usePlanStore((s) => s.setShowAreaSearch);
  const incrementSearchTrigger = usePlanStore((s) => s.incrementSearchTrigger);

  const [activeMarker, setActiveMarker] = useState<{ place: GooglePlace; color: string; index: number } | null>(null);
  const [zoom, setZoom] = useState(15);

  const isAllView = selectedDate === 'all';

  const currentPlaces = isAllView
    ? dayPlans.flatMap((d) => d.places)
    : dayPlans.find((d) => d.date === selectedDate)?.places ?? [];

  const handleAreaSearch = () => {
    setShowAreaSearch(false);
    incrementSearchTrigger(); // MapHandler의 searchTrigger useEffect가 실제 검색 실행
  };

  // flex-1: 나머지 너비를 모두 차지. width:100%는 flex에서 170% 계산을 유발해 너비 흔들림 발생
  return (
    <div style={{ flex: 1, height: '100%', minWidth: 0, position: 'relative' }}>

      {/* "이 지역 검색" 플로팅 버튼 — 지도 드래그/줌 후 표시, 클릭 시 현재 영역 검색 */}
      {showAreaSearch && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10">
          <button
            onClick={handleAreaSearch}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-[#363638] hover:bg-gray-50 dark:hover:bg-[#3a3a3a] text-gray-700 dark:text-white/80 text-sm font-semibold rounded-full shadow-lg border border-gray-200 dark:border-white/10 transition-press active:scale-[0.97] cursor-pointer"
          >
            <Search size={14} className="text-[#2563EB] dark:text-[#60A5FA]" />
            이 지역 검색
          </button>
        </div>
      )}

      <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string}>
        <Map
          defaultCenter={initialCenter ?? DEFAULT_CENTER}
          defaultZoom={15}
          gestureHandling={'greedy'}
          onClick={() => setActiveMarker(null)}
          // mapId 필수 — 없으면 AdvancedMarker 초기화 불가
          // colorScheme은 ThemeApplier에서 imperative setOptions로 처리해 다크모드와 충돌 없음
          mapId={process.env.NEXT_PUBLIC_GOOGLE_MAPS_ID}
        >
          {selectedPlace && <AdvancedMarker position={selectedPlace.location} />}

          {/* 챗봇 미리보기 핀 — 점선 테두리 반투명 물방울로 일정 마커(숫자 원)와 구분 */}
          {previewPlaces.map((place) => (
            <AdvancedMarker key={`preview-${place.place_id}`} position={place.location} title={place.name}>
              <div style={{
                width: 28,
                height: 28,
                borderRadius: '50% 50% 50% 0',
                transform: 'rotate(-45deg)',
                background: 'rgba(37,99,235,0.85)',
                border: '2px dashed white',
                boxShadow: '0 2px 8px rgba(37,99,235,0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <span style={{ transform: 'rotate(45deg)', fontSize: 13, lineHeight: 1 }}>📍</span>
              </div>
            </AdvancedMarker>
          ))}

          {/* 폴리라인 */}
          {isAllView
            ? dayPlans.map((day) =>
                day.places.length > 1 && (
                  <PolylinePath
                    key={day.date}
                    path={day.places.map((p) => p.location)}
                    color={getDayColor(day.date, dayPlans)}
                  />
                )
              )
            : currentPlaces.length > 1 && selectedDate && (
                <PolylinePath
                  path={currentPlaces.map((p) => p.location)}
                  color={getDayColor(selectedDate, dayPlans)}
                />
              )
          }

          {/* 마커 — 줌 레벨에 따라 크기 변동 */}
          {(() => {
            const size = zoomToMarkerSize(zoom);
            const fontSize = Math.max(MARKER_FONT_MIN, Math.round(size * MARKER_FONT_RATIO));

            const renderMarker = (place: GooglePlace, index: number, color: string, dayKey?: string) => {
              const isActive = activeMarker?.place.place_id === place.place_id;
              // 호텔 슬롯이 여러 날짜·같은 날짜에 중복 배치될 수 있으므로 dayKey+index로 유니크 보장
              const markerKey = dayKey ? `${dayKey}-${index}` : `${place.place_id}-${index}`;
              return (
                <AdvancedMarker
                  key={markerKey}
                  position={place.location}
                  onClick={() => setActiveMarker({ place, color, index })}
                >
                  <div style={{
                    background: color,
                    color: 'white',
                    borderRadius: '50%',
                    width: size,
                    height: size,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 'bold',
                    fontSize: fontSize,
                    border: `${Math.max(MARKER_BORDER_MIN, Math.round(size / MARKER_BORDER_DIVISOR))}px solid white`,
                    boxShadow: isActive
                      ? `0 4px 16px rgba(0,0,0,0.45), 0 0 0 3px ${color}55`
                      : '0 2px 8px rgba(0,0,0,0.3)',
                    transform: isActive ? 'scale(1.3)' : 'scale(1)',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease, width 0.1s ease, height 0.1s ease',
                    cursor: 'pointer',
                  }}>
                    {index + 1}
                  </div>
                </AdvancedMarker>
              );
            };

            return isAllView
              ? dayPlans.flatMap((day) =>
                  day.places.map((place, index) => renderMarker(place, index, getDayColor(day.date, dayPlans), day.date))
                )
              : currentPlaces.map((place, index) =>
                  renderMarker(place, index, selectedDate ? getDayColor(selectedDate, dayPlans) : '#4F46E5', selectedDate)
                );
          })()}

          <ThemeApplier theme={theme} />
          <ZoomTracker onZoomChange={setZoom} />
          <PreviewFocuser places={previewPlaces} />

          {activeMarker && (
            <MarkerInfoCard
              place={activeMarker.place}
              color={activeMarker.color}
              index={activeMarker.index}
              onClose={() => setActiveMarker(null)}
              onDetail={() => { setDetailPlace(activeMarker.place); setActiveMarker(null); }}
            />
          )}

          <MapHandler initialCenter={initialCenter} initialQuery={initialQuery} />
        </Map>
      </APIProvider>
    </div>
  );
};

export default MapContainer;
