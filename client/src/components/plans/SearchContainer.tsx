'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, MapPin, Star, Info, Plus, Trash2 } from 'lucide-react';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import Button from '@/components/common/Button';
import { SearchType } from '@/hook/usePlaceSearch';
import { getTag, getPriceLabel } from '@/utils/placeUtils';
import { nestApi } from '@/config/api.config';
import { placeKey } from '@/utils/placeKey';

// SearchType → Google 공식 장소 타입 매핑
// place.types 배열에 이 중 하나라도 포함되면 해당 카테고리로 분류
const CATEGORY_GOOGLE_TYPES: Record<SearchType, string[]> = {
  tourist:   ['tourist_attraction', 'museum', 'art_gallery', 'amusement_park', 'zoo', 'park', 'landmark', 'natural_feature'],
  restaurant: ['restaurant', 'food', 'meal_takeaway', 'meal_delivery'],
  cafe:       ['cafe', 'bakery', 'coffee_shop'],
  // store·supermarket 제외 — 카페·식당도 해당 타입을 가져 쇼핑 필터에 오분류됨
  shopping:   ['shopping_mall', 'department_store', 'clothing_store', 'jewelry_store', 'shoe_store', 'book_store', 'electronics_store', 'home_goods_store', 'gift_shop'],
  bar:        ['bar', 'night_club', 'pub'],
  hotel:      ['lodging'],
  transport:  ['train_station', 'transit_station', 'subway_station', 'bus_station', 'light_rail_station', 'airport'],
};

const CATEGORIES: { label: string; type: SearchType }[] = [
  { label: '관광지', type: 'tourist' },
  { label: '식당',   type: 'restaurant' },
  { label: '카페',   type: 'cafe' },
  { label: '바',     type: 'bar' },
  { label: '쇼핑',   type: 'shopping' },
  { label: '호텔',   type: 'hotel' },
  { label: '교통',   type: 'transport' },
];

// 스켈레톤 카드 — 실제 카드 레이아웃과 동일한 구조로 shimmer 효과
const SkeletonCard = () => (
  <div className="flex gap-3 px-3 py-3 border-b border-gray-50 dark:border-white/5">
    <div className="skeleton w-14 h-14 flex-shrink-0 rounded-xl" />
    <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1">
      <div className="skeleton h-4 rounded-full w-3/4" />
      <div className="skeleton h-3 rounded-full w-1/2" />
      <div className="flex gap-2 mt-1">
        <div className="skeleton h-6 rounded-lg w-16" />
        <div className="skeleton h-6 rounded-lg w-20" />
      </div>
    </div>
  </div>
);

const SearchContainer = ({ initialQuery }: { initialQuery?: string | null }) => {
  const [inputVal, setInputVal] = useState(initialQuery ?? '');
  // 도시 이름이 늦게 오면(수정 화면은 저장된 일정을 불러온 뒤에야 도시를 안다) 비어 있는 입력창에 채운다.
  // 새 일정은 처음부터 채워져 검색 버튼만 누르면 됐는데, 수정 화면은 빈칸이라 눌러도 아무 일이 없었다.
  // 사용자가 이미 입력했으면 건드리지 않는다
  const [prevQuery, setPrevQuery] = useState(initialQuery);
  if (initialQuery !== prevQuery) {
    setPrevQuery(initialQuery);
    if (initialQuery && !inputVal.trim()) setInputVal(initialQuery);
  }
  const inputRef = useRef<HTMLInputElement>(null);
  // 검색을 한 번이라도 실행했는지 — 미검색(진입 직후) 안내와 '결과 없음'을 구분
  const [hasSearched, setHasSearched] = useState(false);
  const setSearchParams        = usePlanStore((s) => s.setSearchParams);
  const aiBusy                 = usePlanStore((s) => s.aiBusy);
  const searchResults          = usePlanStore((s) => s.searchResults);
  const setSelectedPlace       = usePlanStore((s) => s.setSelectedPlace);
  const setDetailPlace         = usePlanStore((s) => s.setDetailPlace);
  const addPlaceToDayPlan      = usePlanStore((s) => s.addPlaceToDayPlan);
  const selectedDate           = usePlanStore((s) => s.selectedDate);
  const searchTypes                = usePlanStore((s) => s.searchTypes);
  const setSearchTypes             = usePlanStore((s) => s.setSearchTypes);
  const incrementCategoryTrigger   = usePlanStore((s) => s.incrementCategoryTrigger);

  const isSearching            = usePlanStore((s) => s.isSearching);
  const hasMore                = usePlanStore((s) => s.hasMore);
  const isLoadingMore          = usePlanStore((s) => s.isLoadingMore);
  const dayPlans               = usePlanStore((s) => s.dayPlans);
  const removePlaceFromDayPlan = usePlanStore((s) => s.removePlaceFromDayPlan);
  const { show }               = useSnackbar();

  const placeIds = searchResults.map((p) => p.place_id).join(',');
  const { data: reviewStats = {} } = useQuery({
    queryKey: ['bulk-stats', placeIds],
    queryFn: () =>
      nestApi
        .get<Record<string, { avgRating: number; count: number }>>(`/review/bulk-stats?ids=${placeIds}`)
        .then((r) => r.data),
    enabled: searchResults.length > 0,
    // 이전 검색 결과 캐시를 새 쿼리 완료 전까지 유지 — 빈 화면 방지
    placeholderData: (prev) => prev,
  });

  // 현재 선택된 날짜에 들어간 항목 — place_id → 항목 키 목록(같은 장소를 여러 번 넣을 수 있다)
  const addedKeysById = new Map<string, string[]>();
  if (selectedDate && selectedDate !== 'all') {
    for (const p of dayPlans.find((d) => d.date === selectedDate)?.places ?? []) {
      if (p.slotType) continue;
      addedKeysById.set(p.place_id, [...(addedKeysById.get(p.place_id) ?? []), placeKey(p)]);
    }
  }

  // 진입 자동검색 제거 — AI-first 흐름에선 검색 결과를 미리 채울 필요가 줄고, 검색 탭을 안 여는
  // 사용자에게도 Places 호출이 나가던 낭비를 막는다. 입력창에 도시명(initialQuery)만 채워 둬
  // 사용자가 검색 버튼만 누르면 바로 검색되게 한다. setSearchParams는 handleSearch에서만 호출.

  // 검색이 한 번이라도 시작되면(텍스트·카테고리·이 지역 검색 모든 경로) hasSearched 확정.
  // 이후 결과 0건이면 '결과 없음', 그 전이면 검색 유도 블록을 보여 두 상황을 구분한다
  useEffect(() => {
    if (isSearching) setHasSearched(true);
  }, [isSearching]);

  // 기본 검색(관광지·식당·카페)에 없는 카테고리 — 선택·해제 시 자동 재검색
  // 재검색은 MapHandler가 직전 검색 맥락을 이어서 한다: 텍스트 검색 중이면 같은 검색어+카테고리로,
  // 이 지역 검색 중이면 지도 영역으로. (예전엔 항상 지도 영역 검색이라 '시즈오카공항' 검색 후
  // 교통을 누르면 검색어가 버려지고 결과가 통째로 갈아치워졌다)
  const API_ONLY_TYPES: SearchType[] = ['shopping', 'bar', 'hotel', 'transport'];

  const handleCategoryClick = (type: SearchType) => {
    if (searchTypes.includes(type)) {
      setSearchTypes([]);
      if (API_ONLY_TYPES.includes(type)) incrementCategoryTrigger();
    } else {
      setSearchTypes([type]);
      if (API_ONLY_TYPES.includes(type)) incrementCategoryTrigger();
    }
  };

  // 카테고리 선택 시 기존 결과를 클라이언트에서 필터링 — 새 API 호출 없음
  // 선택 없으면 전체 표시, 선택 있으면 place.types에 해당 Google 타입이 하나라도 포함된 것만 표시
  const filteredResults = searchTypes.length === 0
    ? searchResults
    : searchResults.filter((place) =>
        searchTypes.some((cat) =>
          CATEGORY_GOOGLE_TYPES[cat].some((t) => place.types.includes(t))
        )
      );

  const handleSearch = () => {
    if (!inputVal.trim()) return;
    // 선택한 카테고리는 유지 — 교통 칩을 켠 채 '시즈오카공항'을 검색하면 교통 안에서 찾는다
    // 같은 검색어여도 searchRequestId가 올라가 재검색된다
    setSearchParams(inputVal.trim());
    // 모바일 키보드 닫기 — 결과 목록이 가려지지 않게
    inputRef.current?.blur();
  };

  // 새 검색 결과가 오면 스크롤을 맨 위로 리셋 — 첫 번째 결과 place_id 변경이 "새 검색"을 의미
  const scrollRef   = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const firstResultId = searchResults[0]?.place_id ?? null;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [firstResultId]);

  // 스크롤 영역이 실제로 스크롤 가능한지 여부 — 불가능하면 더 보기 버튼으로 폴백
  const [isScrollable, setIsScrollable] = useState(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => setIsScrollable(el.scrollHeight > el.clientHeight);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [filteredResults]);

  const incrementLoadMoreTrigger = usePlanStore((s) => s.incrementLoadMoreTrigger);

  // sentinel div가 뷰포트에 들어오면 MapHandler에 loadMore 신호 전달
  const handleLoadMore = useCallback(() => {
    if (!hasMore || isLoadingMore || isSearching) return;
    incrementLoadMoreTrigger();
  }, [hasMore, isLoadingMore, isSearching, incrementLoadMoreTrigger]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) handleLoadMore(); },
      // 스크롤 끝 200px 전에 미리 로드 — 사용자가 빈 화면을 보는 시간 최소화
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [handleLoadMore]);

  const showProgressBar = isSearching && searchResults.length > 0;
  // 첫 검색 중 — 스켈레톤으로 표시
  // isStatsFetching 중에는 이전 캐시(placeholderData)를 유지하므로 스켈레톤 불필요
  const showSkeleton = isSearching && searchResults.length === 0;

  // 패널 외곽(border-r·shadow)은 부모 LeftPanel이 담당 — 여기는 검색 영역만
  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#2c2c2e] relative">

      {/* AI 자동생성·정렬 중 — 검색/추가 조작 차단 오버레이 */}
      {aiBusy && (
        <div className="absolute inset-0 bg-white/70 dark:bg-black/55 flex flex-col items-center justify-center z-20 gap-3">
          <div className="w-8 h-8 border-4 border-[#DBEAFE] dark:border-[#1e3a5f] border-t-[#2563EB] rounded-full animate-spin" />
          <span className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA]">AI 작업 중에는 검색을 할수 없습니다</span>
        </div>
      )}

      {/* 검색창 */}
      <div className="p-3 border-b border-gray-100 dark:border-white/8">
        {/* form submit — 모바일 키보드의 '검색'·엔터와 버튼 탭이 같은 경로를 탄다 */}
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
        >
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="search"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="장소, 도시 검색..."
            className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-white/10 rounded-xl outline-none focus:border-[#2563EB] dark:focus:border-[#3B82F6]/60 focus:ring-2 focus:ring-[#DBEAFE]/60 dark:focus:ring-[#3B82F6]/20 transition-surface bg-white dark:bg-white/5 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/55"
          />
          {/* onMouseDown preventDefault — 탭 순간 입력창 포커스가 빠져 키보드가 먼저 닫히면
              레이아웃이 밀려 click이 버튼을 빗나가던 문제 방지. 키보드는 handleSearch에서 blur로 닫는다 */}
          <Button
            type="submit"
            variant="primary"
            size="sm"
            aria-label="검색"
            onMouseDown={(e) => e.preventDefault()}
          >
            <Search size={16} />
          </Button>
        </form>
      </div>

      {/* 카테고리 필터 — flex-wrap 대신 overflow-x-auto로 고정 높이 유지 */}
      <div className="flex gap-2 px-3 py-2 overflow-x-auto border-b border-gray-100 dark:border-white/8 flex-shrink-0">
        {CATEGORIES.map(({ label, type }) => {
          const isActive = searchTypes.includes(type);
          return (
            <button
              key={type}
              onClick={() => handleCategoryClick(type)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-surface cursor-pointer flex-shrink-0
                ${isActive
                  ? 'bg-gray-900 border-gray-900 text-white dark:bg-[#2563EB] dark:border-[#2563EB] shadow-sm'
                  : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-gray-400 hover:text-gray-800 dark:hover:border-white/30 dark:hover:text-white/70'
                }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* 검색 결과 */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto relative">

        {/* 재검색 중 상단 shimmer 진행 바 — 기존 결과는 그대로 보이면서 업데이트 중임을 표시 */}
        {showProgressBar && (
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#DBEAFE] dark:bg-[#2563EB]/20 z-10 overflow-hidden">
            <div
              className="animate-search-progress h-full w-1/4 bg-gradient-to-r from-transparent via-[#2563EB] to-transparent"
            />
          </div>
        )}

        {/* 첫 검색 중 스켈레톤 카드 */}
        {showSkeleton && (
          <>
            {Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} />)}
          </>
        )}

        {/* 검색 후 결과 0건 — 미검색 유도와 구분해 '결과 없음'을 안내 */}
        {!isSearching && !showSkeleton && hasSearched && filteredResults.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full px-6 text-center gap-2 text-[#0f172a]/65 dark:text-white/55">
            <Search size={36} strokeWidth={1.5} />
            <span className="text-sm">검색 결과가 없어요. 다른 검색어나 지도 이동 후 다시 시도해 보세요</span>
          </div>
        )}

        {/* 미검색 빈 상태 — 진입 자동검색이 없으므로 검색 버튼을 직접 눌러야 함을 안내한다
            (입력창엔 도시명이 채워져 있어 버튼 한 번으로 바로 검색됨) */}
        {!isSearching && !showSkeleton && !hasSearched && filteredResults.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full px-6 text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] dark:bg-white/5 flex items-center justify-center">
              <Search size={26} strokeWidth={1.8} className="text-[#2563EB] dark:text-[#60A5FA]" />
            </div>
            <p className="text-sm text-[#0f172a]/65 dark:text-white/55 leading-relaxed">
              {inputVal.trim()
                ? <>아래 버튼을 눌러 <span className="font-semibold text-[#0f172a] dark:text-white/70">{inputVal.trim()}</span> 주변 장소를 검색하세요</>
                : '검색어를 입력해 여행지 주변 장소를 찾아보세요'}
            </p>
            {inputVal.trim() && (
              <Button variant="primary" size="sm" onClick={handleSearch}>
                <Search size={14} />
                장소 검색
              </Button>
            )}
            <span className="text-xs text-[#0f172a]/65 dark:text-white/55">지도를 움직인 뒤 ‘이 지역 검색’도 가능해요</span>
          </div>
        )}

        {!showSkeleton && filteredResults.map((result: GooglePlace) => (
          <div
            key={result.place_id}
            onClick={() => setSelectedPlace(result)}
            className="flex gap-3 px-3 py-3 border-b border-gray-50 dark:border-white/5 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            {/* 썸네일 — 카테고리별 Lucide 아이콘 + 색상 배경 */}
            {(() => {
              const tag = getTag(result.types ?? []);
              const Icon = tag?.Icon ?? MapPin;
              return (
                <div
                  className="w-14 h-14 flex-shrink-0 rounded-xl flex items-center justify-center"
                  style={{ background: tag ? tag.color + '18' : '#EFF6FF' }}
                >
                  <Icon size={24} strokeWidth={1.8} style={{ color: tag ? tag.color : '#93C5FD' }} />
                </div>
              );
            })()}

            {/* 텍스트 영역 */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <strong className="text-sm font-semibold truncate max-w-[120px] text-gray-900 dark:text-white/90">{result.name}</strong>
                {(() => {
                  const our = reviewStats[result.place_id];
                  // 우리 리뷰가 있으면 우리 평점, 없으면 구글 평점 폴백
                  const rating = (our && our.count > 0) ? our.avgRating : result.rating;
                  if (!rating) return null;
                  return (
                    <span className="flex items-center gap-0.5 text-xs text-amber-400 font-medium">
                      <Star size={11} fill="currentColor" strokeWidth={0} />
                      {rating}
                    </span>
                  );
                })()}
                {(() => {
                  const tag = getTag(result.types ?? []);
                  return tag ? (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                      style={{ background: tag.color + '22', color: tag.color }}
                    >
                      {tag.label}
                    </span>
                  ) : null;
                })()}
                {(() => {
                  const price = getPriceLabel(result.priceLevel);
                  return price ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-gray-100 dark:bg-white/8 text-gray-500 dark:text-white/55">
                      {price}
                    </span>
                  ) : null;
                })()}
              </div>
              <p className="text-xs text-gray-500 dark:text-white/55 mt-0.5 truncate max-w-[80%]">
                {result.formatted_address}
              </p>

              {/* 버튼 */}
              <div className="flex flex-wrap gap-2 mt-2">
                <button
                  onClick={(e) => { e.stopPropagation(); setDetailPlace(result); }}
                  className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-gray-400 hover:text-gray-800 dark:hover:border-white/30 dark:hover:text-white/70 transition-colors cursor-pointer"
                >
                  <Info size={11} />
                  자세히
                </button>
                {addedKeysById.has(result.place_id) ? (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        // 여러 번 넣었으면 마지막에 넣은 것 하나만 뺀다
                        removePlaceFromDayPlan(selectedDate!, addedKeysById.get(result.place_id)!.at(-1)!);
                      }}
                      className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-500/30 text-red-400 dark:text-red-400/80 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer font-medium"
                    >
                      <Trash2 size={11} />
                      삭제하기
                    </button>
                    {/* 같은 장소를 하루에 두 번(점심·저녁 같은 식당, 들렀다 돌아오는 역) 넣을 수 있다 */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addPlaceToDayPlan(selectedDate!, result, { allowDuplicate: true });
                        show(`${result.name}을(를) 한 번 더 추가했어요`, 'success');
                      }}
                      title="같은 장소를 한 번 더 추가"
                      className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-[#DBEAFE] dark:border-white/10 text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors cursor-pointer font-medium"
                    >
                      <Plus size={11} />
                      한 번 더
                      {addedKeysById.get(result.place_id)!.length > 1 && (
                        <span className="tabular-nums">({addedKeysById.get(result.place_id)!.length})</span>
                      )}
                    </button>
                  </>
                ) : (() => {
                  const noDate = dayPlans.length === 0;
                  const isAllView = selectedDate === 'all';
                  const noDay = !selectedDate || isAllView;
                  const isDisabled = noDate || noDay;
                  const tooltip = noDate
                    ? '여행 날짜를 먼저 선택해주세요'
                    : isAllView
                    ? '일정 패널에서 Day 탭을 선택해주세요'
                    : undefined;
                  const label = noDate ? '날짜 미설정' : isAllView ? 'Day 선택 후 추가' : '일정추가';
                  return (
                    <button
                      title={tooltip}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (noDate) { show('여행 날짜를 먼저 선택해주세요.', 'warning'); return; }
                        if (isAllView) { show('일정 패널의 Day 탭에서 날짜를 선택해주세요.', 'warning'); return; }
                        if (noDay) { show('추가할 날짜(Day)를 탭에서 선택해주세요.', 'warning'); return; }
                        addPlaceToDayPlan(selectedDate, result, { allowDuplicate: true });
                      }}
                      className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border transition-colors font-medium
                        ${isDisabled
                          ? 'border-gray-200 dark:border-white/8 text-gray-300 dark:text-white/55 cursor-not-allowed'
                          : 'bg-gray-900 dark:bg-white/10 border-gray-900 dark:border-white/15 text-white dark:text-white/80 hover:bg-gray-700 dark:hover:bg-white/15 cursor-pointer'
                        }`}
                    >
                      <Plus size={11} />
                      {label}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        ))}

        {/* sentinel — 이 div가 뷰포트에 들어오면 IntersectionObserver가 loadMore 호출 */}
        {hasMore && <div ref={sentinelRef} className="h-1" />}

        {/* 추가 로드 중 스피너 */}
        {isLoadingMore && (
          <div className="flex justify-center py-4">
            <div className="w-5 h-5 border-2 border-gray-200 dark:border-white/15 border-t-[#2563EB] rounded-full animate-spin" />
          </div>
        )}

        {/* 결과 끝 안내 — 더 불러올 게 없고 결과가 있을 때 */}
        {!hasMore && filteredResults.length > 0 && !isSearching && !showSkeleton && (
          <p className="text-center text-xs text-gray-500 dark:text-white/55 py-4">
            검색 결과를 모두 불러왔습니다
          </p>
        )}
      </div>

      {/* 더 보기 버튼 — 스크롤이 생기지 않을 때만 표시, 스크롤 가능하면 무한스크롤로 처리 */}
      {hasMore && !isLoadingMore && !isScrollable && (
        <div className="flex justify-center py-2 border-t border-gray-100 dark:border-white/8 flex-shrink-0">
          <button
            onClick={handleLoadMore}
            className="text-xs px-4 py-1.5 rounded-xl border border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-gray-400 hover:text-gray-800 dark:hover:border-white/30 dark:hover:text-white/70 transition-colors cursor-pointer"
          >
            더 보기
          </button>
        </div>
      )}
    </div>
  );
};

export default SearchContainer;
