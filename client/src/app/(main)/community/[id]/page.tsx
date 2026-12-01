import type { Metadata } from 'next';
import CommunityDetailClient from '@/components/community/CommunityDetailClient';
import { getPostMeta } from '@/lib/publicMeta';

interface Props {
  params: Promise<{ id: string }>;
}

// 공유 링크 미리보기 — 조회수를 올리지 않는 /meta를 쓴다
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const post = await getPostMeta(Number(id));
  if (!post) return { title: '커뮤니티' };

  const description = post.excerpt || `${post.authorName}님의 여행 이야기`;
  const images = post.imageUrl ? [{ url: post.imageUrl }] : undefined;
  return {
    title: post.title,
    description,
    openGraph: { title: post.title, description, type: 'article', images },
  };
}

export default async function CommunityDetailPage({ params }: Props) {
  const { id } = await params;
  return <CommunityDetailClient id={Number(id)} />;
}
