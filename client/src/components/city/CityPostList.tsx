'use client';
import { useRouter } from 'next/navigation';
import { Eye, Heart, MessageSquare, PenSquare } from 'lucide-react';
import Button from '@/components/common/Button';
import SkeletonPost from './SkeletonPost';
import type { PostRow } from './cityHubTypes';
import { formatRelativeDate } from './cityHubUtils';

interface CityPostListProps {
  cityName: string;
  posts: PostRow[];
  isPostsLoading: boolean;
  canWrite: boolean;
  onWrite: () => void;
}

// ── 여행 이야기 목록 ────────────────────────────────────────────────────────

export default function CityPostList({ cityName, posts, isPostsLoading, canWrite, onWrite }: CityPostListProps) {
  const router = useRouter();

  return (
    <>
      {isPostsLoading && (
        <>
          <SkeletonPost />
          <SkeletonPost />
          <SkeletonPost />
        </>
      )}

      {!isPostsLoading && posts.length === 0 && (
        <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl p-16 flex flex-col items-center gap-3 text-gray-500 dark:text-white/55 border border-gray-100 dark:border-white/8">
          <MessageSquare size={40} strokeWidth={1.5} />
          <p className="text-sm text-center">
            {cityName}에 대한 첫 번째 이야기를 남겨보세요
          </p>
          {canWrite && (
            <Button variant="primary" onClick={onWrite} className="mt-2 flex items-center gap-1.5">
              <PenSquare size={13} />
              글쓰기
            </Button>
          )}
        </div>
      )}

      {posts.map((post) => (
        <div
          key={post.communityNum}
          onClick={() => router.push(`/community/${post.communityNum}`)}
          className="bg-white dark:bg-[#2c2c2e] rounded-2xl p-5 border border-gray-100 dark:border-white/8 shadow-sm hover:shadow-md dark:hover:border-white/12 transition-surface cursor-pointer group"
        >
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white/90 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors line-clamp-1">
              {post.title}
            </h2>
            <p className="text-sm text-gray-500 dark:text-white/55 line-clamp-2 leading-relaxed">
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
      ))}
    </>
  );
}
