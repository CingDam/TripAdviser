'use client';

import {
  useCallback,
  useMemo,
  useState,
  useRef,
  useEffect,
  memo,
} from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PublicPlanSlider from '@/components/plans/PublicPlanSlider';
import {
  MessageSquare, Eye, Heart, MapPin, PenSquare,
  Search, TrendingUp, Clock, ArrowRight,
} from 'lucide-react';
import { nestApi } from '@/config/api.config';
import { useAuthStore } from '@/store/useAuthStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import Button from '@/components/common/Button';
import type { CityOption } from './CommunityWriteModal';

const CommunityWriteModal = dynamic(
  () => import('./CommunityWriteModal'),
  { ssr: false },
);

export interface CommunityPost {
  communityNum: number;
  title: string;
  content: string;
  viewCount: number;
  likeCount: number;
  createdAt: string;
  user: { userNum: number; name: string };
  city: { cityName: string; country: string } | null;
}

export interface PagedCommunityResponse {
  data: CommunityPost[];
  total: number;
  page: number;
  limit: number;
}

function formatRelativeDate(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  if (diff < MIN) return '방금 전';
  if (diff < HOUR) return `${Math.floor(diff / MIN)}분 전`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}시간 전`;
  if (diff < DAY * 7) return `${Math.floor(diff / DAY)}일 전`;
  const d = new Date(isoString);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

const SkeletonPost = () => (
  <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl p-5 border border-[#2563EB]/20 dark:border-white/8 flex flex-col gap-3">
    <div className="skeleton h-4 w-3/4 rounded-full" />
    <div className="skeleton h-3 w-full rounded-full" />
    <div className="skeleton h-3 w-1/2 rounded-full" />
    <div className="flex gap-3 mt-1">
      <div className="skeleton h-3 w-16 rounded-full" />
      <div className="skeleton h-3 w-16 rounded-full" />
    </div>
  </div>
);

const CommunityPostCard = memo(function CommunityPostCard({
  post,
  onOpen,
}: {
  post: CommunityPost;
  onOpen: (communityNum: number) => void;
}) {
  return (
    <div
      onClick={() => onOpen(post.communityNum)}
      className="bg-white dark:bg-[#2c2c2e] rounded-2xl p-5 border border-[#2563EB]/20 dark:border-white/8 shadow-sm hover:border-[#2563EB]/50 hover:shadow-md dark:hover:border-white/12 transition-surface cursor-pointer group"
    >
      <div className="flex flex-col gap-2">
        {post.city && (
          <span className="flex items-center gap-1 text-[11px] text-[#2563EB] dark:text-[#60A5FA] font-semibold w-fit">
            <MapPin size={10} />
            {post.city.cityName}
          </span>
        )}
        <h3 className="text-sm font-bold text-[#0f172a] dark:text-white/90 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors line-clamp-1">
          {post.title}
        </h3>
        <p className="text-sm text-[#0f172a]/65 dark:text-white/55 line-clamp-2 leading-relaxed">
          {post.content}
        </p>
        <div className="flex items-center justify-between mt-1">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-white/55">
            <span className="font-medium text-gray-600 dark:text-white/50">{post.user.name}</span>
            <span>·</span>
            <span>{formatRelativeDate(post.createdAt)}</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-white/55">
            <span className="flex items-center gap-1"><Eye size={12} />{post.viewCount}</span>
            <span className="flex items-center gap-1"><Heart size={12} />{post.likeCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
});

interface Props {
  initialPosts: PagedCommunityResponse;
  initialCities: CityOption[];
}

const PAGE_LIMIT = 20;
// 검색 입력 후 서버 요청까지의 디바운스 — resize처럼 연속 이벤트라 불가피
const SEARCH_DEBOUNCE_MS = 400;

export default function CommunityListClient({ initialPosts, initialCities }: Props) {
  const router = useRouter();
  const { show } = useSnackbar();
  const token = useAuthStore((s) => s.token);

  // SSR이 첫 페이지를 채워주므로 isLoading은 false로 시작 — 마운트 후 추가 fetch 없음
  const [posts, setPosts] = useState<CommunityPost[]>(initialPosts.data);
  const [total, setTotal] = useState(initialPosts.total);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialPosts.page);
  const [hasMore, setHasMore] = useState(initialPosts.data.length < initialPosts.total);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState<'latest' | 'popular'>('latest');
  // 도시 필터 — 서버에 cityNum으로 요청해 페이지·검색·정렬과 함께 동작한다
  const [selectedCity, setSelectedCity] = useState<number | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [cities] = useState<CityOption[]>(initialCities);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const fetchPosts = useCallback(
    async (params: {
      page?: number; keyword?: string; sort?: 'latest' | 'popular'; cityNum?: number | null; append?: boolean;
    }) => {
      const { page = 1, keyword = searchQuery, sort: s = sort, cityNum = selectedCity, append = false } = params;
      if (append) setIsLoadingMore(true);
      else setIsLoading(true);
      try {
        const res = await nestApi.get<PagedCommunityResponse>('/community', {
          params: { page, limit: PAGE_LIMIT, ...(keyword && { keyword }), ...(cityNum !== null && { cityNum }), sort: s },
        });
        const newPosts = res.data.data;
        if (append) {
          setPosts((prev) => [...prev, ...newPosts]);
        } else {
          setPosts(newPosts);
        }
        setTotal(res.data.total);
        setCurrentPage(page);
        setHasMore(
          append
            ? posts.length + newPosts.length < res.data.total
            : newPosts.length < res.data.total,
        );
      } catch {
        show('게시글을 불러오지 못했습니다', 'error');
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [searchQuery, sort, selectedCity, posts.length, show],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchInput(value);
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      // 키 입력이 연속으로 발생하므로 마지막 입력 후 요청 — 400ms는 사람이 인지 못하는 최소 지연
      debounceTimer.current = setTimeout(() => {
        setSearchQuery(value);
        void fetchPosts({ page: 1, keyword: value, sort });
      }, SEARCH_DEBOUNCE_MS);
    },
    [fetchPosts, sort],
  );

  const handleSortChange = useCallback(
    (newSort: 'latest' | 'popular') => {
      if (newSort === sort) return;
      setSort(newSort);
      void fetchPosts({ page: 1, keyword: searchQuery, sort: newSort });
    },
    [sort, fetchPosts, searchQuery],
  );

  // 글 작성 후 목록 새로고침 — 새 글은 최신순 1페이지에 있으므로
  // 검색어·도시 칩 필터를 초기화하고 최신순으로 재조회해야 작성 글이 즉시 보인다
  const loadPosts = useCallback(() => {
    setSearchInput('');
    setSearchQuery('');
    setSelectedCity(null);
    setSort('latest');
    void fetchPosts({ page: 1, keyword: '', sort: 'latest', cityNum: null });
  }, [fetchPosts]);

  const handleCitySelect = useCallback(
    (cityNum: number | null) => {
      if (cityNum === selectedCity) return;
      setSelectedCity(cityNum);
      void fetchPosts({ page: 1, cityNum });
    },
    [selectedCity, fetchPosts],
  );

  // sentinel div가 뷰포트에 진입하면 다음 페이지 자동 로드
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMore && !isLoading && !isLoadingMore) {
          void fetchPosts({ page: currentPage + 1, append: true });
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isLoadingMore, currentPage, fetchPosts]);

  const selectedCityInfo = useMemo(
    () => cities.find((c) => c.cityNum === selectedCity) ?? null,
    [cities, selectedCity],
  );

  const handlePostOpen = useCallback(
    (communityNum: number) => {
      router.push(`/community/${communityNum}`);
    },
    [router],
  );

  return (
    <div className="min-h-screen bg-white dark:bg-[#1c1c1e]">
      <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col gap-8">

        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#0f172a] dark:text-white">커뮤니티</h1>
            <p className="text-[#0f172a]/65 dark:text-white/55 mt-2">여행자들이 남긴 일정과 후기</p>
          </div>
          {token && (
            <Button variant="primary" onClick={() => setIsModalOpen(true)} className="flex items-center gap-1.5 flex-shrink-0">
              <PenSquare size={14} />
              글쓰기
            </Button>
          )}
        </div>

        <PublicPlanSlider title="공유된 여행 일정" />

        <div className="border-t border-[#DBEAFE]/50 dark:border-white/8" />

        <section className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-[#0f172a] dark:text-white">
              {searchQuery
                ? `"${searchQuery}" 검색 결과 · ${total}건`
                : selectedCityInfo ? `${selectedCityInfo.cityName} 이야기 · ${total}건` : '여행 이야기'}
            </h2>
            <div className="flex items-center gap-1 bg-gray-100 dark:bg-[#2c2c2e] rounded-xl p-1">
              <button
                type="button"
                onClick={() => handleSortChange('latest')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-surface cursor-pointer
                  ${sort === 'latest'
                    ? 'bg-white dark:bg-[#3a3a3c] text-[#2563EB] dark:text-[#93C5FD] shadow-sm'
                    : 'text-gray-600 dark:text-white/60 hover:text-gray-800 dark:hover:text-white/80'
                  }`}
              >
                <Clock size={12} />
                최신순
              </button>
              <button
                type="button"
                onClick={() => handleSortChange('popular')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-surface cursor-pointer
                  ${sort === 'popular'
                    ? 'bg-white dark:bg-[#3a3a3c] text-[#2563EB] dark:text-[#93C5FD] shadow-sm'
                    : 'text-gray-600 dark:text-white/60 hover:text-gray-800 dark:hover:text-white/80'
                  }`}
              >
                <TrendingUp size={12} />
                인기순
              </button>
            </div>
          </div>

          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-white/55 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="제목, 본문 또는 작성자 검색"
              className="w-full pl-9 pr-4 py-2.5 text-sm rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/8 text-[#0f172a] dark:text-white/90 placeholder:text-[#0f172a]/65 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/20 focus:border-[#2563EB] transition-surface"
            />
          </div>

          {cities.length > 0 && (
            <div className="flex flex-col gap-2">
              {/* 도시 필터 — 한 줄 가로 스크롤. 누르면 그 도시 글만 서버에서 다시 불러온다(페이지 이동 없음) */}
              <div role="group" aria-label="도시로 거르기" className="-mx-6 px-6 flex gap-2 overflow-x-auto snap-x scroll-px-6 pb-1 no-scrollbar edge-fade-x">
                <button
                  type="button"
                  aria-pressed={selectedCity === null}
                  onClick={() => handleCitySelect(null)}
                  className={`shrink-0 snap-start flex items-center gap-1.5 h-9 rounded-full text-sm font-semibold transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 px-4 ${selectedCity === null ? 'bg-[#0f172a] text-white border-[#0f172a] dark:bg-white dark:text-[#0f172a] dark:border-white' : 'bg-white text-[#0f172a]/75 border-[#DBEAFE] hover:border-[#2563EB]/60 hover:text-[#0f172a] dark:bg-[#2c2c2e] dark:text-white/65 dark:border-white/10 dark:hover:border-white/30 dark:hover:text-white'}`}
                >
                  전체
                </button>
                {cities.map((city) => {
                  const active = selectedCity === city.cityNum;
                  return (
                    <button
                      type="button"
                      key={city.cityNum}
                      aria-pressed={active}
                      onClick={() => handleCitySelect(active ? null : city.cityNum)}
                      className={`shrink-0 snap-start flex items-center gap-1.5 h-9 rounded-full text-sm font-semibold transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 pl-1 pr-3.5 ${active ? 'bg-[#0f172a] text-white border-[#0f172a] dark:bg-white dark:text-[#0f172a] dark:border-white' : 'bg-white text-[#0f172a]/75 border-[#DBEAFE] hover:border-[#2563EB]/60 hover:text-[#0f172a] dark:bg-[#2c2c2e] dark:text-white/65 dark:border-white/10 dark:hover:border-white/30 dark:hover:text-white'}`}
                    >
                      {city.imageUrl ? (
                        <Image src={city.imageUrl} alt="" width={28} height={28} sizes="28px" className="w-7 h-7 rounded-full object-cover" />
                      ) : (
                        <span className="w-7 h-7 rounded-full flex items-center justify-center bg-[#EEF3F8] dark:bg-white/10">
                          <MapPin size={13} className="text-[#2563EB] dark:text-[#93C5FD]" />
                        </span>
                      )}
                      {city.cityName}
                    </button>
                  );
                })}
              </div>
              {selectedCityInfo && (
                <Link
                  href={`/city/${selectedCityInfo.cityNum}`}
                  className="self-start inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] dark:text-[#93C5FD] hover:underline underline-offset-4"
                >
                  {selectedCityInfo.cityName} 여행 정보·일정 보러 가기
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          )}

          <div className="grid lg:grid-cols-2 gap-3">
            {isLoading && (
              <>
                <SkeletonPost />
                <SkeletonPost />
                <SkeletonPost />
                <SkeletonPost />
              </>
            )}

            {!isLoading && posts.length === 0 && (
              <div className="lg:col-span-2 bg-white dark:bg-[#2c2c2e] rounded-2xl border border-[#2563EB]/20 dark:border-white/8 p-16 flex flex-col items-center gap-3 text-[#0f172a]/65 dark:text-white/55">
                <MessageSquare size={40} strokeWidth={1.5} />
                <span className="text-sm">
                  {searchInput
                    ? '검색 결과가 없습니다'
                    : selectedCityInfo ? `${selectedCityInfo.cityName} 이야기가 아직 없습니다` : '아직 게시글이 없습니다'}
                </span>
              </div>
            )}

            {!isLoading &&
              posts.map((post) => (
                <CommunityPostCard key={post.communityNum} post={post} onOpen={handlePostOpen} />
              ))}
          </div>

          <div ref={sentinelRef} className="h-4" />
          {isLoadingMore && (
            <div className="flex justify-center py-4">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-white/55">
                <div className="w-4 h-4 border-2 border-[#2563EB]/30 border-t-[#2563EB] rounded-full animate-spin" />
                불러오는 중...
              </div>
            </div>
          )}
        </section>
      </div>

      <CommunityWriteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        cities={cities}
        onPosted={loadPosts}
      />
    </div>
  );
}
