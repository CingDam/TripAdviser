import type { Metadata } from 'next';
import { InfoPage } from '@/components/info/InfoPage';

export const metadata: Metadata = { title: '공지사항 | Planit' };

// 공지 데이터 — 공지 게시판(백엔드)이 생기기 전까지 여기에 직접 추가한다. 최신이 위로
const NOTICES: { date: string; title: string; body: string }[] = [];

export default function NoticePage() {
  return (
    <InfoPage eyebrow="Notice" title="공지사항">
      {NOTICES.length === 0 ? (
        <p className="py-16 text-center text-gray-400 dark:text-white/30">등록된 공지사항이 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100 dark:divide-white/8 border-y border-gray-100 dark:border-white/8">
          {NOTICES.map((n) => (
            <li key={n.date + n.title} className="py-4">
              <p className="text-xs text-gray-400 dark:text-white/30">{n.date}</p>
              <p className="font-semibold text-gray-900 dark:text-white mt-1">{n.title}</p>
              <p className="mt-2 text-gray-600 dark:text-white/60 whitespace-pre-line">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </InfoPage>
  );
}
