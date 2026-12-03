'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  MapPin,
  MessageSquare,
  MessagesSquare,
  PenSquare,
} from 'lucide-react';
import { nestApi } from '@/config/api.config';
import { useAuthStore } from '@/store/useAuthStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import Button from '@/components/common/Button';
import ChatPanel from './ChatPanel';
import PublicPlanSlider from '@/components/plans/PublicPlanSlider';
import WeatherCard, { WeatherCardSkeleton } from './WeatherCard';
import AttractionsCard, { AttractionsCardSkeleton } from './AttractionsCard';
import SkeletonPost from './SkeletonPost';
import CityPostList from './CityPostList';
import CityPostModal from './CityPostModal';
import { useCityWeather } from './hooks/useCityWeather';
import type { Attraction, CityDetail, CommunityPost, PostRow } from './cityHubTypes';

// ── 내부 컨텐츠 (APIProvider 안에서 useMapsLibrary 사용) ───────────────────

function CityHubContent({ cityNum }: { cityNum: number }) {
  const router = useRouter();
  const { show } = useSnackbar();
  const { token } = useAuthStore();
  const placesLib = useMapsLibrary('places');
  // PlacesService는 HTMLDivElement를 attribution 컨테이너로 요구 — 숨겨진 div 사용
  const attractionsDivRef = useRef<HTMLDivElement>(null);

  const [city, setCity] = useState<CityDetail | null>(null);
  const [attractions, setAttractions] = useState<Attraction[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [isPostsLoading, setIsPostsLoading] = useState(true);
  const [isCityLoading, setIsCityLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'posts' | 'chat'>('posts');

  // 글쓰기 모달
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalContent, setModalContent] = useState('');
  const [modalImages, setModalImages] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { weather, weatherFailed, loadWeather } = useCityWeather();

  // 도시 정보 로드 → 성공하면 날씨
  useEffect(() => {
    void (async () => {
      try {
        const cityRes = await nestApi.get<CityDetail>(`/city/${cityNum}`);
        setCity(cityRes.data);
        void loadWeather(cityRes.data.lat, cityRes.data.lng);
      } catch {
        show('도시 정보를 불러오지 못했습니다', 'error');
      } finally {
        setIsCityLoading(false);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityNum]);

  // 도시가 확정되면 커뮤니티 게시글 로드
  useEffect(() => {
    if (!city) return;
    void loadPosts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  // Google Places — 주변 관광지 검색
  useEffect(() => {
    if (!placesLib || !city || !attractionsDivRef.current) return;
    const service = new placesLib.PlacesService(attractionsDivRef.current);
    service.nearbySearch(
      { location: { lat: city.lat, lng: city.lng }, radius: 8000, type: 'tourist_attraction' },
      (results, status) => {
        if (status === placesLib.PlacesServiceStatus.OK && results) {
          setAttractions(
            results.slice(0, 6).map((r) => ({
              name: r.name ?? '',
              rating: r.rating,
              photo: r.photos?.[0]?.getUrl({ maxWidth: 300 }),
              vicinity: r.vicinity ?? '',
            })),
          );
        }
      },
    );
  }, [placesLib, city]);

  const loadPosts = async () => {
    if (!city) return;
    setIsPostsLoading(true);
    try {
      // findAll은 페이지네이션 객체를 반환 — .data 배열 추출
      const res = await nestApi.get<{ data: CommunityPost[] }>(`/community?cityNum=${city.cityNum}`);
      const rows = await Promise.all(
        res.data.data.map(async (post) => {
          try {
            const likeRes = await nestApi.get<{ count: number }>(`/community/${post.communityNum}/like`);
            return { ...post, likeCount: likeRes.data.count };
          } catch {
            return { ...post, likeCount: 0 };
          }
        }),
      );
      setPosts(rows);
    } catch {
      show('게시글을 불러오지 못했습니다', 'error');
    } finally {
      setIsPostsLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!modalTitle.trim() || !modalContent.trim()) {
      show('제목과 내용을 입력해주세요', 'warning');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await nestApi.post<{ communityNum: number }>('/community', {
        title: modalTitle.trim(),
        content: modalContent.trim(),
        cityNum: city!.cityNum,
      });
      if (modalImages.length > 0) {
        const form = new FormData();
        modalImages.forEach((file) => form.append('images', file));
        await nestApi.post(`/community/${res.data.communityNum}/images`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }
      show('게시글이 등록되었습니다', 'success');
      closeModal();
      void loadPosts();
    } catch {
      show('등록에 실패했습니다', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setModalTitle('');
    setModalContent('');
    setModalImages([]);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    setModalImages((prev) => [...prev, ...files].slice(0, 5));
    e.target.value = '';
  };

  // ── 로딩 스켈레톤 ────────────────────────────────────────────────────────

  if (isCityLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#1c1c1e]">
        <div className="skeleton h-72 w-full" />
        <div className="max-w-7xl mx-auto px-6 py-8 grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 flex flex-col gap-4">
            <div className="skeleton h-6 w-32 rounded-xl" />
            <SkeletonPost />
            <SkeletonPost />
            <SkeletonPost />
          </div>
          <div className="flex flex-col gap-6">
            <div className="skeleton h-64 w-full rounded-3xl" />
            <div className="skeleton h-72 w-full rounded-3xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!city) return null;

  // ── 렌더 ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#1c1c1e]">
      {/* PlacesService attribution용 숨겨진 div */}
      <div ref={attractionsDivRef} className="hidden" />

      {/* 히어로 배너 */}
      <div className="relative h-72 w-full overflow-hidden">
        {city.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={city.imageUrl} alt={city.cityName} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-slate-500" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

        {/* 뒤로가기 */}
        <button
          onClick={() => router.push('/community')}
          className="absolute top-6 left-6 flex items-center gap-1.5 text-sm text-white/80 hover:text-white transition-colors bg-black/30 backdrop-blur-sm px-3 py-1.5 rounded-full cursor-pointer"
        >
          <ArrowLeft size={13} />
          커뮤니티
        </button>

        {/* 도시 정보 */}
        <div className="absolute bottom-0 left-0 right-0 max-w-7xl mx-auto px-6 pb-8">
          <p className="text-white/60 text-sm flex items-center gap-1 mb-1">
            <MapPin size={12} />
            {city.country}
          </p>
          <h1 className="text-5xl md:text-6xl font-extrabold text-white tracking-[-0.03em]">{city.cityName}</h1>
          <p className="text-white/50 text-sm mt-1.5">{city.planCount.toLocaleString()}개의 여행 일정</p>
        </div>
      </div>

      {/* 본문 — 2/3 + 1/3 그리드 */}
      <div className="max-w-7xl mx-auto px-6 py-8 grid lg:grid-cols-3 gap-8 items-start">

        {/* 왼쪽: 탭 (여행 이야기 / 실시간 채팅) */}
        <div className="lg:col-span-2 flex flex-col gap-5">
          <PublicPlanSlider cityNum={city.cityNum} title={`${city.cityName} 공유 일정`} />

          <div className="flex items-center justify-between">
            {/* 탭 */}
            <div className="flex items-center gap-1 bg-gray-100 dark:bg-white/8 rounded-2xl p-1">
              <button
                onClick={() => setActiveTab('posts')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-surface cursor-pointer ${
                  activeTab === 'posts'
                    ? 'bg-white dark:bg-[#2c2c2e] text-gray-900 dark:text-white/90 shadow-sm'
                    : 'text-gray-600 dark:text-white/60 hover:text-gray-800 dark:hover:text-white/80'
                }`}
              >
                <MessageSquare size={14} />
                여행 이야기
                {posts.length > 0 && (
                  <span className="text-xs font-normal text-gray-500 dark:text-white/55">{posts.length}</span>
                )}
              </button>
              <button
                onClick={() => setActiveTab('chat')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-surface cursor-pointer ${
                  activeTab === 'chat'
                    ? 'bg-white dark:bg-[#2c2c2e] text-gray-900 dark:text-white/90 shadow-sm'
                    : 'text-gray-600 dark:text-white/60 hover:text-gray-800 dark:hover:text-white/80'
                }`}
              >
                <MessagesSquare size={14} />
                실시간 채팅
              </button>
            </div>

            {activeTab === 'posts' && token && (
              <Button variant="primary" onClick={() => setIsModalOpen(true)} className="flex items-center gap-1.5">
                <PenSquare size={13} />
                글쓰기
              </Button>
            )}
          </div>

          {activeTab === 'posts' && (
            <CityPostList
              cityName={city.cityName}
              posts={posts}
              isPostsLoading={isPostsLoading}
              canWrite={Boolean(token)}
              onWrite={() => setIsModalOpen(true)}
            />
          )}

          {activeTab === 'chat' && (
            <ChatPanel cityNum={cityNum} cityName={city.cityName} />
          )}
        </div>

        {/* 오른쪽: 사이드바 (스크롤 시 고정) */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-6">
          {/* 날씨를 못 불러왔으면 스켈레톤 대신 다시 시도 */}
          {!weather && weatherFailed && (
            <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl border border-gray-100 dark:border-white/8 p-5 flex items-center justify-between gap-4">
              <p className="text-sm text-[#0f172a]/70 dark:text-white/60">날씨를 불러오지 못했어요</p>
              <Button variant="secondary" size="sm" onClick={() => void loadWeather(city.lat, city.lng)}>
                다시 시도
              </Button>
            </div>
          )}
          {/* 날씨 스켈레톤 — 로드 전 */}
          {!weather && !weatherFailed && <WeatherCardSkeleton />}
          {weather && <WeatherCard weather={weather} />}

          {/* 관광지 스켈레톤 — Places API 로드 전 */}
          {attractions.length === 0 && placesLib === null && <AttractionsCardSkeleton />}
          <AttractionsCard attractions={attractions} />
        </div>
      </div>

      {/* 글쓰기 모달 */}
      {isModalOpen && (
        <CityPostModal
          cityName={city.cityName}
          title={modalTitle}
          content={modalContent}
          images={modalImages}
          isSubmitting={isSubmitting}
          onTitleChange={setModalTitle}
          onContentChange={setModalContent}
          setImages={setModalImages}
          onImageSelect={handleImageSelect}
          onClose={closeModal}
          onSubmit={() => void handleSubmit()}
        />
      )}
    </div>
  );
}

// ── 외부 export — APIProvider 래핑 ──────────────────────────────────────────

export default function CityHubClient({ cityNum }: { cityNum: number }) {
  return (
    <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!}>
      <CityHubContent cityNum={cityNum} />
    </APIProvider>
  );
}
