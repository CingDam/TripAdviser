import usePlanStore, { GooglePlace } from "@/store/usePlanStore";
import { useCallback, useRef } from "react";

type PlaceLib = google.maps.PlacesLibrary;
type Map = google.maps.Map;
export type SearchType = 'tourist' | 'restaurant' | 'cafe' | 'shopping' | 'bar' | 'hotel' | 'transport';

// 카테고리당 여러 서브쿼리로 분산 검색 — 단일 쿼리 20개 한도를 우회해 다양성 확보
const SEARCH_QUERIES: Record<SearchType, string[]> = {
  tourist:    ['tourist attraction landmark', 'museum art gallery', 'amusement park theme park', 'park nature scenic'],
  restaurant: ['restaurant local food', 'fine dining seafood'],
  cafe:       ['cafe coffee', 'dessert bakery'],
  shopping:   ['shopping mall department store fashion', 'market souvenir shop duty free'],
  bar:        ['bar pub nightclub'],
  hotel:      ['hotel resort accommodation'],
  // 공항을 버스·페리와 한 쿼리에 묶으면 공항이 밀려나 따로 분리
  transport:  ['airport', 'train station subway', 'bus terminal ferry'],
};

// Basic SKU 필드만 요청 — Enterprise 필드(regularOpeningHours 등)는 상세 패널 열 때 MapHandler에서 별도 호출
const BASIC_FIELDS = ['id', 'displayName', 'location', 'formattedAddress', 'types', 'rating', 'userRatingCount', 'priceLevel'];

// 첫 검색 시 카테고리당 결과 수 — 20개씩 추가 로드
const PAGE_SIZE = 20;

const formatPlace = (p: google.maps.places.Place): GooglePlace => ({
  place_id: p.id,
  name: p.displayName ?? '',
  formatted_address: p.formattedAddress ?? '',
  location: { lat: p.location?.lat() || 0, lng: p.location?.lng() || 0 },
  types: p.types || [],
  rating: p.rating ?? null,
  user_ratings_total: p.userRatingCount ?? null,
  // PriceLevel은 Google Places enum — number로 변환해서 저장
  priceLevel: p.priceLevel != null ? Number(p.priceLevel) : null,
  // weekdayDescriptions/phone/website 는 의도적으로 제외 (undefined = 아직 미조회)
  // PlaceDetailContainer가 열릴 때 MapHandler에서 fetchFields로 별도 조회
});

// 단일 카테고리 검색 — restriction(밖 결과 제외) 또는 bias(근처 우선, 밖도 허용) 중 하나
const searchOneCategory = async (
  placeLib: PlaceLib,
  query: string,
  restriction: google.maps.LatLngBounds | null | undefined,
  bias?: google.maps.LatLngBounds | null,
): Promise<google.maps.places.Place[]> => {
  const { places } = await placeLib.Place.searchByText({
    textQuery: query,
    fields: BASIC_FIELDS,
    maxResultCount: PAGE_SIZE,
    language: 'ko',
    ...(restriction ? { locationRestriction: restriction } : bias ? { locationBias: bias } : {}),
  });
  return places;
};

// 좌표 중심 정사각 bounds — 위도 1도 ≈ 111km
const boxAround = (c: { lat: number; lng: number }, delta: number) =>
  new google.maps.LatLngBounds(
    { lat: c.lat - delta, lng: c.lng - delta },
    { lat: c.lat + delta, lng: c.lng + delta },
  );

// 지도 영역 — 숨겨진 패널(모바일 탭) 등으로 bounds가 없거나 점에 가깝게 퇴화하면
// locationRestriction이 0건을 내므로 지도 중심 ±0.05°(약 5km)로 대체
const usableMapBounds = (map: Map): google.maps.LatLngBounds | null => {
  const b = map.getBounds();
  const span = b?.toSpan();
  if (b && span && span.lat() > 0.005 && span.lng() > 0.005) return b;
  const c = map.getCenter();
  return c ? boxAround({ lat: c.lat(), lng: c.lng() }, 0.05) : null;
};

// 인기도 점수 — 카테고리 편향 없이 실제 방문량이 높은 곳이 상위에 오도록
// log 사용 이유: 리뷰 수가 선형으로 영향하면 대형 관광지가 지나치게 유리해짐
const score = (p: GooglePlace) =>
  (p.rating ?? 0) * Math.log10((p.user_ratings_total ?? 1) + 1);

export const usePlaceSearch = (placeLib: PlaceLib | null, map: Map | null) => {
  const setSearchResults    = usePlanStore((s) => s.setSearchResults);
  const appendSearchResults = usePlanStore((s) => s.appendSearchResults);
  const setIsSearching      = usePlanStore((s) => s.setIsSearching);
  const setIsLoadingMore    = usePlanStore((s) => s.setIsLoadingMore);
  const setHasMore          = usePlanStore((s) => s.setHasMore);

  // 현재 검색 컨텍스트 — loadMore 시 버퍼에서 꺼내는 데 사용
  const searchContextRef = useRef<{
    query: string;
    types: SearchType[];
    bounds: google.maps.LatLngBounds | null;
    // 전체 결과 중 아직 표시 안 된 나머지 — 더 보기/무한스크롤 시 20개씩 꺼냄
    buffer: GooglePlace[];
  } | null>(null);

  // 새 검색 — 전체 서브쿼리 한번에 호출, 결과를 버퍼에 보관
  // 카테고리 순차 호출 — 병렬 호출 시 Rate Limit(429) 위험
  const search = useCallback(async (
    query: string,
    types: SearchType[],
    panTo = false,
    // panTo=true(도시 진입 자동검색)일 때 도시 중심 좌표 — 글로벌 검색 방지용 반경 제한에 사용
    cityCenter?: { lat: number; lng: number } | null,
  ) => {
    if (!placeLib || !map) return;

    setIsSearching(true);
    setHasMore(false);

    try {
      // 사용자가 직접 입력한 검색 — 도시 진입 자동검색(cityCenter 있음)·이 지역 검색(panTo=false)과 구분
      const isUserQuery = panTo && !cityCenter && query.trim().length > 0;

      // 입력어 그대로의 결과 — '시즈오카공항'처럼 특정 장소명을 찾을 때 이게 1순위여야 한다.
      // 예전엔 입력어 뒤에 'tourist attraction landmark' 등을 붙여서만 검색해
      // 디즈니랜드·USJ 같은 전국 인기 관광지가 인기도 점수로 위를 차지하고, 정작 찾던 장소는 묻혔다
      let directHits: GooglePlace[] = [];
      let restriction: google.maps.LatLngBounds | null = null;

      if (isUserQuery) {
        try {
          // 현재 지도(=여행 도시) 근처를 우선하되 밖도 허용 — 다른 도시 이름을 직접 쳐도 찾을 수 있게
          const raw = await searchOneCategory(placeLib, query, null, usableMapBounds(map));
          directHits = raw.map(formatPlace);
        } catch (e) {
          console.warn('[usePlaceSearch] 입력어 검색 실패', e);
        }
        // 주변 카테고리 결과는 찾은 장소(없으면 지도 중심) 주변 약 20km로 제한
        const c = map.getCenter();
        const anchor = directHits[0]?.location ?? (c ? { lat: c.lat(), lng: c.lng() } : null);
        restriction = anchor ? boxAround(anchor, 0.18) : null;
      } else if (panTo && cityCenter) {
        // 도시 진입 자동검색 — 도시 중심 약 20km로 제한해 글로벌 검색 방지
        // SearchByTextRequest.locationRestriction은 LatLngBounds만 허용 — Circle 불가
        restriction = boxAround(cityCenter, 0.18);
      } else if (!panTo) {
        // 이 지역 검색·카테고리 선택 — 현재 지도 영역
        restriction = usableMapBounds(map);
      }

      const allPlaces: GooglePlace[] = [];

      for (const type of types) {
        for (const subQuery of SEARCH_QUERIES[type]) {
          try {
            // 도시 진입 자동검색만 '도시명 + 카테고리'. 사용자 입력은 위치를 restriction으로 묶었으니 카테고리어만
            const q = panTo && cityCenter ? `${query} ${subQuery}` : subQuery;
            const places = await searchOneCategory(placeLib, q, restriction);
            allPlaces.push(...places.map(formatPlace));
          } catch (e) {
            // 개별 서브쿼리 실패는 건너뛰고 계속 — 원인 추적용으로 로그만 남긴다
            console.warn('[usePlaceSearch] 서브쿼리 실패', subQuery, e);
          }
        }
      }

      // bounds 밖 장소 후처리 필터 — API locationRestriction이 완벽하지 않아 이중 검증
      const inBounds = restriction
        ? allPlaces.filter((p) => restriction!.contains({ lat: p.location.lat, lng: p.location.lng }))
        : allPlaces;

      // 입력어 결과는 Google 관련도 순서 그대로 맨 앞, 나머지는 인기도 점수순으로 뒤에
      const directIds = new Set(directHits.map((p) => p.place_id));
      const rest = inBounds
        .filter((p, i, arr) => !directIds.has(p.place_id) && arr.findIndex((a) => a.place_id === p.place_id) === i)
        .sort((a, b) => score(b) - score(a));
      const deduped = [...directHits, ...rest];

      // 첫 20개만 표시 — 나머지는 버퍼에 보관
      const firstPage = deduped.slice(0, PAGE_SIZE);
      const buffer    = deduped.slice(PAGE_SIZE);

      setSearchResults(firstPage);
      setHasMore(buffer.length > 0);

      const bounds = panTo ? null : map.getBounds() ?? null;
      searchContextRef.current = { query, types, bounds, buffer };

      if (firstPage[0] && panTo) {
        map.panTo(firstPage[0].location);
        // 특정 장소를 찾은 경우 그 주변으로 줌 — 이후 카테고리(교통 등) 선택 시 지도 영역 검색이 이 근처에서 돌도록
        if (directHits.length > 0) map.setZoom(14);
      }
    } finally {
      setIsSearching(false);
    }
  }, [placeLib, map, setSearchResults, setIsSearching, setHasMore]);

  // 추가 로드 — 버퍼에서 20개씩 꺼내 기존 목록에 append
  const loadMore = useCallback(async () => {
    const ctx = searchContextRef.current;
    if (!ctx || ctx.buffer.length === 0) return;

    setIsLoadingMore(true);

    const nextPage  = ctx.buffer.slice(0, PAGE_SIZE);
    const remaining = ctx.buffer.slice(PAGE_SIZE);

    searchContextRef.current = { ...ctx, buffer: remaining };

    appendSearchResults(nextPage);
    setHasMore(remaining.length > 0);
    setIsLoadingMore(false);
  }, [appendSearchResults, setHasMore, setIsLoadingMore]);

  // 직전 검색의 검색어 — ''이면 이 지역 검색, 아니면 텍스트 검색(도시 진입 자동검색 포함)
  const getLastQuery = useCallback(() => searchContextRef.current?.query ?? '', []);

  return { search, loadMore, getLastQuery };
};
