'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ThumbsUp, Eye, ArrowRight, MapPin } from 'lucide-react';
import { nestApi } from '@/config/api.config';

interface Post {
  communityNum: number;
  title: string;
  content: string;
  viewCount: number;
  createdAt: string;
  user: { name: string };
  city: { cityName: string } | null;
}

// viewCount 기준 상위 3개 — 메인 랜딩용이므로 likeCount 별도 조회 생략
const TOP_COUNT = 3;

// 스켈레톤 카드
const SkeletonCard = () => (
  <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl border border-[#DBEAFE]/20 dark:border-white/8 p-5 flex flex-col gap-3">
    <div className="skeleton h-4 w-16 rounded-full" />
    <div className="skeleton h-5 w-3/4 rounded-full" />
    <div className="skeleton h-4 w-full rounded-full" />
    <div className="skeleton h-4 w-2/3 rounded-full" />
    <div className="flex justify-between mt-auto pt-3">
      <div className="skeleton h-3 w-20 rounded-full" />
      <div className="skeleton h-3 w-24 rounded-full" />
    </div>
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
    <section id="community" className="py-20 bg-white dark:bg-[#252527]">
      <div className="max-w-7xl mx-auto px-4">

        {/* 섹션 헤더 */}
        <div className="flex items-end justify-between mb-10">
          <div>
            <h2 className="text-3xl font-extrabold text-[#0f172a] dark:text-white">인기 게시글</h2>
            <p className="text-[#0f172a]/65 dark:text-white/55 mt-2">다른 여행자들의 생생한 후기와 일정을 참고해보세요</p>
          </div>
          <Link
            href="/community"
            className="hidden md:flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] dark:text-white/80 hover:text-[#1D4ED8] dark:hover:text-white transition-colors"
          >
            전체 보기 <ArrowRight size={15} />
          </Link>
        </div>

        {/* 게시글 카드 */}
        <div className="grid md:grid-cols-3 gap-4">
          {isLoading && (
            <>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </>
          )}

          {posts.map((post) => (
            <div key={post.communityNum}>
              <Link
                href={`/community/${post.communityNum}`}
                className="group bg-white dark:bg-[#2c2c2e] rounded-2xl border border-[#DBEAFE]/20 dark:border-white/8 hover:border-[#DBEAFE]/50 dark:hover:border-white/15 hover:shadow-md dark:hover:bg-[#343436] transition-surface p-5 flex flex-col gap-3 h-full"
              >
                {/* 도시 태그 */}
                {post.city ? (
                  <span className="flex items-center gap-1 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] w-fit">
                    <MapPin size={10} />
                    {post.city.cityName}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-[#0f172a]/65 dark:text-white/55 w-fit">자유</span>
                )}

                <div>
                  <h3 className="font-bold text-[#0f172a] dark:text-white/90 leading-snug group-hover:text-[#2563EB] dark:group-hover:text-white transition-colors line-clamp-2">
                    {post.title}
                  </h3>
                  <p className="text-sm text-[#0f172a]/65 dark:text-white/55 mt-2 leading-relaxed line-clamp-2">
                    {post.content}
                  </p>
                </div>

                <div className="mt-auto pt-3 border-t border-[#DBEAFE]/15 dark:border-white/6 flex items-center justify-between text-xs text-[#0f172a]/65 dark:text-white/55">
                  <span className="font-medium text-[#0f172a]/65 dark:text-white/55">{post.user.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1"><ThumbsUp size={11} />0</span>
                    <span className="flex items-center gap-1"><Eye size={11} />{post.viewCount.toLocaleString()}</span>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-center md:hidden">
          <Link
            href="/community"
            className="flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] dark:text-white/80 border border-[#DBEAFE]/40 dark:border-white/20 px-5 py-2.5 rounded-xl hover:border-[#2563EB] dark:hover:border-white/40 hover:text-[#1D4ED8] dark:hover:text-white transition-colors"
          >
            전체 보기 <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Community;
