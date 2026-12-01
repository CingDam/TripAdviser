'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, CalendarPlus, ImageDown, WifiOff } from 'lucide-react';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { DAY_COLORS } from '@/constants/dayColors';
import { buildIcs, downloadBlob, groupByDay, safeFileName, type ExportablePlan } from '@/utils/planExport';

// 일정 내보내기 메뉴 — 캘린더 파일(.ics), 일정 이미지(PNG), 오프라인 보기 안내.
// 이미지는 화면 밖에 그린 '요약 카드'를 PNG로 찍는다(지도는 다른 출처 이미지라 캔버스로 옮길 수 없어 뺀다)
export default function PlanExportMenu({ plan, offline }: { plan: ExportablePlan; offline: boolean }) {
  const { show } = useSnackbar();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // 바깥 클릭·Esc로 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const fileBase = safeFileName(plan.planName);

  const exportIcs = () => {
    const ics = buildIcs(plan, window.location.href);
    downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `${fileBase}.ics`);
    setOpen(false);
    show('캘린더 파일을 내려받았어요. 열면 캘린더 앱에 추가돼요', 'success');
  };

  const exportImage = async () => {
    if (!cardRef.current) return;
    setBusy(true);
    try {
      // 무거운 라이브러리라 누를 때만 불러온다
      const { toPng } = await import('html-to-image');
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      downloadBlob(blob, `${fileBase}.png`);
      show('일정 이미지를 저장했어요', 'success');
    } catch {
      show('이미지를 만들지 못했어요', 'error');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  const days = groupByDay(plan);
  const item =
    'w-full flex items-start gap-3 px-3 py-2.5 rounded-xl text-left text-sm hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-50';

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="일정 내보내기"
        title="내보내기"
        className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-500 hover:text-[#2563EB] hover:bg-[#EFF6FF] dark:hover:bg-white/8 border border-gray-200 dark:border-white/8 transition-colors cursor-pointer"
      >
        <Download size={15} />
      </button>

      {/* 좁은 화면 — 버튼이 줄바꿈돼 왼쪽 끝에 오면 버튼 기준 메뉴가 화면 밖으로 잘린다. 하단 시트로 띄운다 */}
      {open && (
        <div className="fixed inset-0 z-40 bg-black/30 sm:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}
      {open && (
        <div
          role="menu"
          className="fixed inset-x-3 bottom-3 z-50 safe-bottom rounded-2xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#2c2c2e] p-1.5 shadow-xl animate-toast-in
            sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-11 sm:z-30 sm:w-72 sm:animate-none"
        >
          <button role="menuitem" type="button" className={item} onClick={exportIcs}>
            <CalendarPlus size={16} className="mt-0.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden />
            <span>
              <span className="block font-semibold text-[#0f172a] dark:text-white">캘린더에 추가 (.ics)</span>
              <span className="block text-xs text-[#0f172a]/65 dark:text-white/55">구글·애플·네이버 캘린더에서 열려요</span>
            </span>
          </button>
          <button role="menuitem" type="button" className={item} onClick={() => void exportImage()} disabled={busy}>
            <ImageDown size={16} className="mt-0.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden />
            <span>
              <span className="block font-semibold text-[#0f172a] dark:text-white">{busy ? '이미지 만드는 중…' : '이미지로 저장'}</span>
              <span className="block text-xs text-[#0f172a]/65 dark:text-white/55">Day별 장소 순서를 한 장에</span>
            </span>
          </button>
          <div className="flex items-start gap-3 px-3 py-2.5 text-sm">
            <WifiOff size={16} className="mt-0.5 shrink-0 text-[#0f172a]/55 dark:text-white/50" aria-hidden />
            <span className="text-xs leading-relaxed text-[#0f172a]/65 dark:text-white/55 break-keep">
              {offline
                ? '이 일정은 한 번 열어 두면 인터넷이 없어도 다시 열려요(지도 제외).'
                : '공개 일정은 한 번 열어 두면 인터넷이 없어도 다시 열려요. 내 비공개 일정은 기기에 보관하지 않아요.'}
            </span>
          </div>
        </div>
      )}

      {/* 이미지로 찍을 요약 카드 — 화면 밖에 둔다(display:none이면 찍히지 않는다) */}
      <div aria-hidden className="fixed -left-[10000px] top-0">
        <div ref={cardRef} className="w-[600px] bg-white p-10 text-[#0f172a]" style={{ fontFamily: 'var(--font-sans)' }}>
          <p className="text-sm font-bold text-[#2563EB]">
            Plan<span className="text-[#93C5FD]">it</span>
            {plan.city && <span className="ml-2 font-semibold text-[#0f172a]/60">· {plan.city.cityName}</span>}
          </p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-tight">{plan.planName}</h2>
          {plan.startDate && (
            <p className="mt-2 text-base text-[#0f172a]/65">
              {plan.startDate}
              {plan.endDate && plan.endDate !== plan.startDate ? ` ~ ${plan.endDate}` : ''}
            </p>
          )}
          <div className="mt-8 flex flex-col gap-6">
            {days.map(({ date, places }, i) => (
              <div key={date}>
                <p className="flex items-center gap-2 text-sm font-bold">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />
                  Day {i + 1} <span className="font-medium text-[#0f172a]/55">{date}</span>
                </p>
                <ol className="mt-2.5 flex flex-col gap-1.5 border-l-2 border-[#DBEAFE] pl-4">
                  {places.map((p, n) => (
                    <li key={`${date}-${n}`} className="text-[15px]">
                      <span className="mr-2 font-bold tabular-nums text-[#2563EB]">{n + 1}</span>
                      {p.locationName ?? '장소'}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
