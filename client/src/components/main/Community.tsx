'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';
import { nestApi } from '@/config/api.config';

interface Post {
  communityNum: number;
  title: string;
  viewCount: number;
  createdAt: string;
  user: { name: string };
  city: { cityName: string } | null;
}

// viewCount 기준 상위 3개 — 메인 랜딩용이므로 likeCount 별도 조회 생략
const TOP_COUNT = 3;

// 불러오는 동안 보여줄 줄 — 실제 줄과 같은 높이
const SkeletonRow = () => (
  <div className="flex flex-col gap-2.5">
    <div className="skeleton h-3 w-16 rounded-full" />
    <div className="skeleton h-5 w-3/4 rounded-full" />
    <div className="skeleton h-3 w-32 rounded-full" />
  </div>
);

const Community = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    nestApi
      .get<{ data: Post[] }>('/community')
      .then((res) => {
        // viewCount 내림차순으로 상위 3개 선택
        const top = [...res.data.data]
          .sort((a, b) => b.viewCount - a.viewCount)
          .slice(0, TOP_COUNT);
        setPosts(top);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  // 불러온 뒤 글이 없으면 빈 칸 대신 섹션 자체를 숨긴다
  if (!isLoading && posts.length === 0) return null;

  return (
    <section id="community" className="py-20 bg-[#F6F8FB] dark:bg-[#252527]">
      <div className="max-w-7xl mx-auto px-4 grid lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] gap-10 lg:gap-16">
        {/* 왼쪽: 제목 — 넓은 화면에선 스크롤해도 따라온다 */}
        <div className="lg:sticky lg:top-28 self-start">
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
            여행자들이 남긴<br className="hidden lg:block" /> 일정과 후기
          </h2>
          <Link
            href="/community"
            className="mt-4 inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] transition-colors"
          >
            커뮤니티 전체 보기 <ArrowRight size={15} />
          </Link>
        </div>

        {/* 오른쪽: 글 목록 — 카드 대신 줄 단위로 읽히게 */}
        <ol className="divide-y divide-[#0f172a]/10 dark:divide-white/10 border-y border-[#0f172a]/10 dark:border-white/10">
          {isLoading &&
            Array.from({ length: TOP_COUNT }).map((_, i) => (
              <li key={i} className="py-6"><SkeletonRow /></li>
            ))}

          {posts.map((post) => (
            <li key={post.communityNum}>
              <Link
                href={`/community/${post.communityNum}`}
                className="group grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-2 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
              >
                <p className="col-span-2 flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                  {post.city ? (<><MapPin size={11} />{post.city.cityName}</>) : '자유 글'}
                </p>
                <h3 className="text-lg md:text-xl font-bold leading-snug text-[#0f172a] dark:text-white group-hover:text-[#2563EB] dark:group-hover:text-[#93C5FD] transition-colors line-clamp-2">
                  {post.title}
                </h3>
                <ArrowUpRight size={20} className="row-span-2 self-center text-[#0f172a]/40 dark:text-white/40 group-hover:text-[#2563EB] dark:group-hover:text-[#93C5FD] transition-colors" aria-hidden />
                <p className="text-sm text-[#0f172a]/65 dark:text-white/55 line-clamp-1">
                  {post.user.name} · 조회 {post.viewCount.toLocaleString()}
                </p>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export default Community;
