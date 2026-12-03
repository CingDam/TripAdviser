import { create } from "zustand";
import { SearchType } from "@/hook/usePlaceSearch";
import { placeKey, withUid } from "@/utils/placeKey";
import type { PickedCity } from "@/hook/useCityAutocomplete";

// AI 자동정렬이 부여하는 이동수단 — ai-server VALID_TRANSIT_MODES와 동기화
export type TransitMode = '도보' | '전철' | '버스' | '기차' | '차량';
// 여행 속도 — ai-server가 하루 가용 시간을 정해 장소 수를 고른다(services/day_selector.PACES)
export type TravelPace = 'relaxed' | 'normal' | 'packed';

export interface GooglePlace {
  place_id: string;
  name: string;
  formatted_address: string;
  location: {
    lat: number;
    lng: number;
  };
  types: string[];
  rating?: number | null;
  user_ratings_total?: number | null;
  icon?: string;
  openNow?: boolean | null;
  // weekdayDescriptions: ["월요일: 오전 9:00 ~ 오후 10:00", ...] 형태의 배열
  weekdayDescriptions?: string[] | null;
  phone?: string | null;
  website?: string | null;
  photoUrl?: string | null;
  // AI 자동정렬이 부여한 시간대 레이블 — '오전·점심·오후·저녁·야간' 중 하나
  timeSlot?: string | null;
  // AI 자동정렬이 부여한 '직전 장소 → 이 장소' 구간 이동수단 (추정값)
  // 첫 장소는 null. 실제 노선 데이터가 아닌 LLM 거리·도시 규모 추론이라 추정치다
  transitMode?: TransitMode | null;
  // AI 자동생성이 부여한 카테고리 — '관광지·식당·카페·쇼핑·자연·문화' 중 하나
  category?: string | null;
  // Google Places priceLevel — 0(무료)~4(매우 비쌈), null이면 가격 정보 없음
  priceLevel?: number | null;
  // 자동배치 슬롯 구분 — 일반 장소와 분리해 항상 첫/마지막에 고정
  slotType?: 'hotel' | 'airport_depart' | 'airport_arrive' | null;
  // insertTransitStops가 넣은 하차역(화면 전용, 저장 안 함) — 다시 정렬할 때 빼고 새로 넣어 역이 쌓이지 않게
  autoTransit?: boolean;
  // 일정 안 항목 구분용(화면 전용, 저장 안 함) — 같은 장소를 두 번 넣어도 따로 지우고 옮길 수 있게. utils/placeKey 참조
  uid?: string;
  // 사용자가 장소에 남긴 메모 — tb_day_plan.memo
  memo?: string | null;
}

export interface DayPlan {
  date: string; // "2024-01-01"
  places: GooglePlace[];
}

// GET /api/plan/:id 응답의 dayPlans 항목 형태 — 저장된 데이터 로드 시 사용
export interface SavedDayPlanItem {
  placeId: string | null;
  locationName: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  planDate: string;
  sortOrder: number;
  memo?: string | null;
}

// 여행 설정 — 날짜 범위 확정 후 공항/호텔 선택에 사용
export interface TripConfig {
  hotel: GooglePlace | null;
  airportDepart: GooglePlace | null; // 집 공항 (인천) — 첫날 맨 앞 출발 + 마지막날 맨 뒤 귀국 도착
  airportArrive: GooglePlace | null; // 현지 공항 (간사이) — 첫날 도착 + 마지막날 출국 출발
  // 항공편 시각 "HH:mm" — 첫날 가용시간(현지 도착 후)·마지막날 가용시간(출국 전) 판단용.
  // 자동생성 시 ai-server가 이 시각으로 첫날/마지막날 장소 수를 차등 결정한다. 미설정이면 null.
  arrivalTime: string | null;   // 현지 공항 도착 시각 (첫날)
  departureTime: string | null; // 현지 공항 출국 시각 (마지막날)
  // 1인 전체 예산(KRW, 항공·숙박 제외) — 자동생성 시 ai-server가 그 안에 맞춰 일정 구성. 미설정이면 null
  budget: number | null;
  // 현지 차량(렌터카·자가용) 이용 여부 — false면 이동수단 추정에서 '차량'을 제외하고 대중교통으로만 안내
  useCar: boolean;
}

interface PlanState {
  searchParams: string;
  setSearchParams: (value: string) => void;
  // 검색 요청마다 증가 — 같은 검색어로 다시 검색해도 MapHandler가 재실행되도록
  searchRequestId: number;
  searchResults: GooglePlace[];
  setSearchResults: (value: GooglePlace[]) => void;
  appendSearchResults: (value: GooglePlace[]) => void;
  isSearching: boolean;
  setIsSearching: (value: boolean) => void;
  // AI 자동생성·정렬 진행 중 — 다른 패널(검색·일정)의 dayPlans 수정 조작을 막기 위한 전역 잠금
  aiBusy: boolean;
  setAiBusy: (value: boolean) => void;
  // 스크롤 끝 도달 시 추가 로드 가능 여부
  hasMore: boolean;
  setHasMore: (value: boolean) => void;
  // 추가 로드 중 스피너 표시용
  isLoadingMore: boolean;
  setIsLoadingMore: (value: boolean) => void;
  // SearchContainer가 스크롤 끝에 닿으면 증가 → MapHandler가 감지해 loadMore 실행
  loadMoreTrigger: number;
  incrementLoadMoreTrigger: () => void;
  currentLatLng: { lat: number; lng: number } | null;
  setCurrentLatLng: (value: { lat: number; lng: number }) => void;
  selectedPlace: GooglePlace | null;
  setSelectedPlace: (value: GooglePlace | null) => void;
  detailPlace: GooglePlace | null;
  setDetailPlace: (value: GooglePlace | null) => void;
  // 챗봇 ActionCard '지도에서 보기' — 아직 일정에 추가 안 된 추천 장소를 지도에 임시 핀으로 미리 표시
  previewPlaces: GooglePlace[];
  setPreviewPlaces: (value: GooglePlace[]) => void;

  dayPlans: DayPlan[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  addDayPlan: (date: string) => void;
  removeDayPlan: (date: string) => void;
  // allowDuplicate — 사용자가 직접 누른 추가만 true. AI 경로(자동생성·챗봇)는 같은 장소를 두 번 넣지 않는다
  addPlaceToDayPlan: (date: string, place: GooglePlace, opts?: { allowDuplicate?: boolean }) => void;
  // key — placeKey(place). 같은 장소가 여러 개면 그 항목 하나만 지운다
  removePlaceFromDayPlan: (date: string, key: string) => void;
  updatePlaceMemo: (date: string, key: string, memo: string) => void;
  // 카테고리 필터: 선택된 타입 목록 (빈 배열 = 전체)
  searchTypes: SearchType[];
  setSearchTypes: (types: SearchType[]) => void;
  // MapHandler가 감지해서 재검색을 트리거하는 카운터
  searchTrigger: number;
  incrementSearchTrigger: () => void;
  // 카테고리 칩 선택 — 직전 검색이 텍스트 검색이면 같은 검색어로, 아니면 지도 영역으로 재검색
  categoryTrigger: number;
  incrementCategoryTrigger: () => void;
  // 지도 이동 후 "이 지역 검색" 버튼 표시 여부
  showAreaSearch: boolean;
  setShowAreaSearch: (value: boolean) => void;

  clearDayPlans: () => void;
  resetDayPlans: (dates: string[]) => void;
  reorderDayPlan: (date: string, places: GooglePlace[]) => void;
  // 날짜별 방문 도시 — 다도시 여행 시 자동생성 AI에 전달
  dayCities: Record<string, string>;
  setDayCities: (dayCities: Record<string, string>) => void;
  // 여행 설정에서 고른 도시들(방문 순서, 첫 도시가 대표) — 좌표는 Day 탭을 바꿀 때 지도를 그 도시로 옮기는 데 쓴다
  tripCities: PickedCity[];
  setTripCities: (cities: PickedCity[]) => void;
  // 플랜 페이지 이탈 확인 모달 표시 여부 — Header·layout 간 공유
  showExitGuard: boolean;
  setShowExitGuard: (visible: boolean) => void;
  // 이탈 확정 시 플랜 전체 초기화
  fullReset: () => void;

  // 기존 일정 수정 시 설정 — null이면 신규 생성, 숫자면 PUT /api/plan/:id/full 호출
  currentPlanNum: number | null;
  currentPlanName: string | null;
  currentIsPublic: boolean;
  // 수정 모드에서 SavePlanModal 도시 드롭다운 초기값으로 사용
  currentCityNum: number | null;
  // 수정 모드에서 Calendar range 복원에 사용 — items의 planDate 범위에서 파생
  currentStartDate: string | null;
  currentEndDate: string | null;
  // 저장된 일정 데이터를 에디터에 로드 — SavedDayPlanItem[]을 DayPlan[]으로 변환
  loadPlanData: (planNum: number, planName: string, isPublic: boolean, items: SavedDayPlanItem[], cityNum?: number | null) => void;
  // 마지막으로 저장(또는 불러온) 시점의 dayPlans — 같은 참조면 그 뒤로 바뀐 게 없다는 뜻(스토어는 바꿀 때마다 새 배열을 만든다).
  // 이탈 경고를 '저장 안 한 변경이 있을 때'만 띄우는 데 쓴다
  savedDayPlans: DayPlan[] | null;
  // 저장 직후 편집 화면에 머무를 때 — 다음 저장이 수정(PUT)이 되도록 일정 번호·이름·도시를 기록한다
  markSaved: (planNum: number, planName: string, isPublic: boolean, cityNum: number | null) => void;

  // 여행 스타일(STYLE_CHIPS의 value) — 새 일정 마법사에서 고르고 일정 화면 설정에서 바꾼다. 자동생성·챗봇 요청에 붙는다
  travelStyle: string | null;
  setTravelStyle: (style: string | null) => void;
  // 교통·숙소(tripConfig)와 따로 둔다 — 거기 넣으면 속도만 바꿔도 날짜별 숙소·공항 칸을 다시 깐다
  travelPace: TravelPace;
  setTravelPace: (pace: TravelPace) => void;
  // 마법사의 'AI로 일정 만들기' — 일정 화면의 챗봇 패널이 마운트되면 한 번 읽고 끈 뒤 자동생성을 시작한다
  pendingAutoGenerate: boolean;
  setPendingAutoGenerate: (value: boolean) => void;

  // 여행 공항/호텔 설정
  tripConfig: TripConfig;
  setTripConfig: (config: TripConfig) => void;
  // tripConfig를 기반으로 dayPlans 각 날짜에 슬롯 자동배치
  applyTripConfig: () => void;
}

const usePlanStore = create<PlanState>((set) => ({
  searchParams: "",
  setSearchParams: (value) => set((state) => ({ searchParams: value, searchRequestId: state.searchRequestId + 1 })),
  searchRequestId: 0,
  searchResults: [],
  setSearchResults: (value) => set({ searchResults: value }),
  appendSearchResults: (value) => set((state) => ({
    searchResults: [...state.searchResults, ...value],
  })),
  isSearching: false,
  setIsSearching: (value) => set({ isSearching: value }),
  aiBusy: false,
  setAiBusy: (value) => set({ aiBusy: value }),
  hasMore: false,
  setHasMore: (value) => set({ hasMore: value }),
  isLoadingMore: false,
  setIsLoadingMore: (value) => set({ isLoadingMore: value }),
  loadMoreTrigger: 0,
  incrementLoadMoreTrigger: () => set((state) => ({ loadMoreTrigger: state.loadMoreTrigger + 1 })),
  currentLatLng: null,
  setCurrentLatLng: (value) => set({ currentLatLng: value }),
  selectedPlace: null,
  setSelectedPlace: (value) => set({ selectedPlace: value }),
  detailPlace: null,
  // 같은 place_id면 이미 조회한 상세 필드(영업시간·전화·웹사이트·사진)를 유지 — 재클릭 시 깜빡임 방지
  setDetailPlace: (value) => set((state) => {
    if (!value) return { detailPlace: null };
    if (state.detailPlace?.place_id === value.place_id && state.detailPlace.weekdayDescriptions !== undefined) {
      return { detailPlace: { ...value, weekdayDescriptions: state.detailPlace.weekdayDescriptions, phone: state.detailPlace.phone, website: state.detailPlace.website, photoUrl: state.detailPlace.photoUrl, openNow: state.detailPlace.openNow } };
    }
    return { detailPlace: value };
  }),
  previewPlaces: [],
  setPreviewPlaces: (value) => set({ previewPlaces: value }),

  searchTypes: [],
  setSearchTypes: (types) => set({ searchTypes: types }),
  searchTrigger: 0,
  incrementSearchTrigger: () => set((state) => ({ searchTrigger: state.searchTrigger + 1 })),
  categoryTrigger: 0,
  incrementCategoryTrigger: () => set((state) => ({ categoryTrigger: state.categoryTrigger + 1 })),
  showAreaSearch: false,
  setShowAreaSearch: (value) => set({ showAreaSearch: value }),

  dayPlans: [],
  selectedDate: "",
  setSelectedDate: (date) => set({ selectedDate: date }),
  addDayPlan: (date) => set((state) => {
    const exists = state.dayPlans.some((d) => d.date === date);
    if (exists) return state;
    return { dayPlans: [...state.dayPlans, { date, places: [] }] };
  }),
  removeDayPlan: (date) => set((state) => ({
    dayPlans: state.dayPlans.filter((d) => d.date !== date)
  })),
  addPlaceToDayPlan: (date, place, opts) => set((state) => ({
    dayPlans: state.dayPlans.map((d) => {
      if (d.date !== date) return d;
      if (!opts?.allowDuplicate && d.places.some((p) => p.place_id === place.place_id)) return d;

      // 일반 장소가 들어갈 범위: 앞쪽 before 슬롯 블록 뒤 ~ 뒤쪽 after 슬롯 블록 앞
      const firstNormal = d.places.findIndex((p) => !p.slotType);
      const lastNormal  = d.places.map((p, i) => (!p.slotType ? i : -1)).filter((i) => i !== -1).at(-1);

      let spliceIdx: number;
      if (lastNormal !== undefined) {
        // 이미 일반 장소가 있으면 마지막 일반 장소 바로 다음
        spliceIdx = lastNormal + 1;
      } else if (firstNormal === -1) {
        // 슬롯만 있는 상태 — 뒤쪽 연속 슬롯 앞에 삽입
        let tail = d.places.length;
        while (tail > 0 && d.places[tail - 1].slotType) tail--;
        // 앞뒤 모두 슬롯이면(tail === 0) 전체 슬롯 수의 절반 위치를 before/after 경계로 간주
        spliceIdx = tail === 0 ? Math.ceil(d.places.length / 2) : tail;
      } else {
        spliceIdx = firstNormal;
      }

      const next = [...d.places];
      // 새 항목으로 복사 — 일정 속 카드(상세 보기)에서 다시 추가하면 그 카드의 uid·메모가 따라오기 때문
      next.splice(spliceIdx, 0, withUid({ ...place, uid: undefined, memo: null }));
      return { ...d, places: next };
    })
  })),
  removePlaceFromDayPlan: (date, key) => set((state) => ({
    dayPlans: state.dayPlans.map((d) =>
      d.date === date
        ? { ...d, places: d.places.filter((p) => placeKey(p) !== key) }
        : d
    )
  })),
  updatePlaceMemo: (date, key, memo) => set((state) => ({
    dayPlans: state.dayPlans.map((d) =>
      d.date === date
        ? { ...d, places: d.places.map((p) => (placeKey(p) === key ? { ...p, memo: memo || null } : p)) }
        : d
    ),
  })),
  clearDayPlans: () => set((state) => ({
    dayPlans: state.dayPlans.map((d) => ({ ...d, places: [] })),
    selectedDate: state.selectedDate,
  })),
  resetDayPlans: (dates) => set((state) => {
    const existing = new Map(state.dayPlans.map((d) => [d.date, d.places]));
    // 날짜 범위 변경 시 기존 장소 보존 — 범위 밖 날짜만 제거, 새 날짜는 빈 배열로 추가
    // 시작·종료일도 함께 바꾼다 — 좌측 패널 날짜 요약과 마법사·설정 창 달력이 모두 이 값을 본다
    return {
      dayPlans: dates.map((date) => ({
        date,
        places: existing.get(date) ?? [],
      })),
      currentStartDate: dates[0] ?? null,
      currentEndDate: dates[dates.length - 1] ?? null,
    };
  }),
  reorderDayPlan: (date, places) => set((state) => ({
    dayPlans: state.dayPlans.map((d) =>
      // 정렬·하차역 삽입 결과는 uid 없는 새 객체일 수 있다 — 없는 것만 새로 붙인다
      d.date === date ? { ...d, places: places.map(withUid) } : d
    ),
  })),
  dayCities: {},
  setDayCities: (dayCities) => set({ dayCities }),
  tripCities: [],
  setTripCities: (cities) => set({ tripCities: cities }),
  showExitGuard: false,
  setShowExitGuard: (visible) => set({ showExitGuard: visible }),
  // 이탈 시 검색·일정 상태 전체 초기화
  fullReset: () => set(() => ({
    dayPlans: [],
    selectedDate: '',
    searchResults: [],
    searchParams: '',
    searchTypes: [],
    showAreaSearch: false,
    hasMore: false,
    isLoadingMore: false,
    loadMoreTrigger: 0,
    selectedPlace: null,
    detailPlace: null,
    previewPlaces: [],
    showExitGuard: false,
    aiBusy: false,
    dayCities: {},
    tripCities: [],
    currentPlanNum: null,
    currentPlanName: null,
    currentIsPublic: false,
    currentCityNum: null,
    currentStartDate: null,
    currentEndDate: null,
    savedDayPlans: null,
    travelStyle: null,
    travelPace: 'normal',
    pendingAutoGenerate: false,
    tripConfig: { hotel: null, airportDepart: null, airportArrive: null, arrivalTime: null, departureTime: null, budget: null, useCar: true },
  })),

  currentPlanNum: null,
  currentPlanName: null,
  currentIsPublic: false,
  currentCityNum: null,
  currentStartDate: null,
  currentEndDate: null,
  savedDayPlans: null,
  markSaved: (planNum, planName, isPublic, cityNum) => set((state) => ({
    currentPlanNum: planNum,
    currentPlanName: planName,
    currentIsPublic: isPublic,
    currentCityNum: cityNum,
    savedDayPlans: state.dayPlans,
  })),

  travelStyle: null,
  setTravelStyle: (style) => set({ travelStyle: style }),
  travelPace: 'normal',
  setTravelPace: (pace) => set({ travelPace: pace }),
  pendingAutoGenerate: false,
  setPendingAutoGenerate: (value) => set({ pendingAutoGenerate: value }),

  tripConfig: { hotel: null, airportDepart: null, airportArrive: null, arrivalTime: null, departureTime: null, budget: null, useCar: true },
  setTripConfig: (config) => set({ tripConfig: config }),
  applyTripConfig: () => set((state) => {
    const { hotel, airportDepart, airportArrive } = state.tripConfig;
    const days = state.dayPlans;
    if (days.length === 0) return state;

    const isDayTrip = days.length === 1;

    return {
      dayPlans: days.map((day, i) => {
        const isFirst = i === 0;
        const isLast  = i === days.length - 1;

        // 슬롯이 아닌 일반 장소만 유지 — 재적용 시 기존 슬롯 제거
        const normalPlaces = day.places.filter((p) => !p.slotType);

        const before: GooglePlace[] = [];
        const after: GooglePlace[]  = [];

        // 왕복 동선 — 가는 편: 출발지(집)→도착지(현지) / 오는 편: 현지→집 (역순)
        // airportDepart=집 공항(인천), airportArrive=현지 공항(간사이)
        if (isDayTrip) {
          // 당일치기: 인천 출발 → 간사이 도착 → 관광 → 간사이 출발 → 인천 도착
          if (airportDepart) before.push({ ...airportDepart, slotType: 'airport_depart' });
          if (airportArrive) before.push({ ...airportArrive, slotType: 'airport_arrive' });
          if (airportArrive) after.push({ ...airportArrive, slotType: 'airport_arrive' });
          if (airportDepart) after.push({ ...airportDepart, slotType: 'airport_depart' });
        } else {
          if (isFirst) {
            // 첫날: 인천 출발 → 간사이 도착 → 관광 → 호텔 체크인
            if (airportDepart) before.push({ ...airportDepart, slotType: 'airport_depart' });
            if (airportArrive) before.push({ ...airportArrive, slotType: 'airport_arrive' });
            if (hotel)         after.push({ ...hotel, slotType: 'hotel' });
          } else if (isLast) {
            // 마지막날: 호텔 체크아웃 → 관광 → 간사이 출발 → 인천 도착 (가는 편의 역순)
            if (hotel)         before.push({ ...hotel, slotType: 'hotel' });
            if (airportArrive) after.push({ ...airportArrive, slotType: 'airport_arrive' });
            if (airportDepart) after.push({ ...airportDepart, slotType: 'airport_depart' });
          } else {
            // 중간날: 호텔 → 관광 → 호텔
            if (hotel) {
              before.push({ ...hotel, slotType: 'hotel' });
              after.push({ ...hotel, slotType: 'hotel' });
            }
          }
        }

        return { ...day, places: [...before, ...normalPlaces, ...after] };
      }),
    };
  }),

  // 저장된 dayPlans 데이터를 에디터 형식으로 변환해 스토어에 적재
  loadPlanData: (planNum, planName, isPublic, items, cityNum) => {
    // planDate · sortOrder 기준 정렬 후 날짜별 그룹핑
    const sorted = [...items]
      .filter((i) => i.placeId !== null)
      .sort((a, b) => {
        if (a.planDate !== b.planDate) return a.planDate.localeCompare(b.planDate);
        return a.sortOrder - b.sortOrder;
      });

    const map = new Map<string, GooglePlace[]>();
    for (const item of sorted) {
      if (!map.has(item.planDate)) map.set(item.planDate, []);
      // GooglePlace 부분 복원 — types·rating 등 저장 안 된 필드는 기본값
      map.get(item.planDate)!.push(withUid({
        place_id: item.placeId!,
        name: item.locationName ?? '',
        formatted_address: item.address ?? '',
        location: { lat: item.lat ?? 0, lng: item.lng ?? 0 },
        types: [],
        rating: null,
        memo: item.memo ?? null,
      }));
    }

    const dayPlans = Array.from(map.entries()).map(([date, places]) => ({ date, places }));

    // 저장된 dayPlan 항목의 planDate 전체에서 범위를 파생 — placeId 필터 전 원본 사용
    const allDates = [...new Set(items.map((i) => i.planDate))].sort();
    const startDate = allDates[0] ?? null;
    const endDate   = allDates[allDates.length - 1] ?? null;

    set({
      currentPlanNum: planNum,
      currentPlanName: planName,
      currentIsPublic: isPublic,
      currentCityNum: cityNum ?? null,
      currentStartDate: startDate,
      currentEndDate: endDate,
      dayPlans,
      savedDayPlans: dayPlans,
      selectedDate: dayPlans[0]?.date ?? '',
    });
  },
}));

export default usePlanStore;
