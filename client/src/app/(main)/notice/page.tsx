import type { Metadata } from 'next';
import { InfoPage } from '@/components/info/InfoPage';
import Image from 'next/image';
import { NOTICES, NOTICE_IMAGE_SIZE } from '@/lib/notices';

export const metadata: Metadata = { title: '공지사항 | Planit' };

export default function NoticePage() {
  return (
    <InfoPage title="공지사항">
      {NOTICES.length === 0 ? (
        <p className="py-16 text-center text-gray-500 dark:text-white/55">등록된 공지사항이 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100 dark:divide-white/8 border-y border-gray-100 dark:border-white/8">
          {NOTICES.map((n) => (
            <li key={n.date + n.title} className="py-4">
              <p className="text-xs text-gray-500 dark:text-white/55">{n.date}</p>
              <p className="font-semibold text-gray-900 dark:text-white mt-1">{n.title}</p>
              {/* 화면 캡처 — 넓은 화면은 한 줄에 나란히, 좁은 화면은 옆으로 넘겨 본다 */}
              {n.images && n.images.length > 0 && (
                <ul className="mt-4 -mx-4 px-4 flex gap-3 overflow-x-auto snap-x snap-mandatory sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 sm:max-w-2xl sm:overflow-visible">
                  {n.images.map((img) => (
                    <li key={img.src} className="snap-start shrink-0 w-[60%] sm:w-auto">
                      <figure>
                        <Image
                          src={img.src}
                          alt={img.alt}
                          width={NOTICE_IMAGE_SIZE.width}
                          height={NOTICE_IMAGE_SIZE.height}
                          sizes="(min-width: 640px) 220px, 60vw"
                          className="w-full h-auto rounded-2xl border border-gray-100 dark:border-white/8 bg-gray-50"
                        />
                        <figcaption className="mt-2 text-xs text-gray-500 dark:text-white/55 break-keep">{img.caption}</figcaption>
                      </figure>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-gray-600 dark:text-white/60 whitespace-pre-line">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </InfoPage>
  );
}
