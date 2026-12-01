'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// 키보드로 이동할 수 있는 요소 — 숨겨진 파일 입력 등은 아래에서 크기로 한 번 더 거른다
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// 열린 순서대로 쌓인 모달 — 겹쳐 열렸을 때 맨 위 모달만 키보드에 반응하게 한다
const openModals: HTMLElement[] = [];

// 화면 전체 모달 오버레이 — body로 포탈 + fixed.
// 일정 페이지의 모달들이 패널(absolute, overflow-hidden, 데스크톱 280px 안팎) 안에서
// absolute로 그려지면 모바일에선 헤더~하단 탭바 사이 높이로, 데스크톱에선 패널 폭으로 잘렸다.
// p-4로 화면 가장자리 여백을 두고, 카드 쪽에서 w-full max-w-[..] max-h-full로 화면 안에 맞춘다
export default function ModalOverlay({
  children,
  label,
  onClose,
  onEscape = onClose,
  zIndex = 'z-[200]',
}: {
  children: React.ReactNode;
  // 화면낭독기가 읽는 모달 이름
  label: string;
  // 바깥(어두운 배경) 클릭 시 닫기 — 생략하면 바깥 클릭으로 닫히지 않는다
  onClose?: () => void;
  // Esc로 닫기 — 기본은 onClose. 바깥 클릭으로는 닫지 않는 모달은 이것만 넘긴다
  onEscape?: () => void;
  zIndex?: string;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  // 닫을 때 포커스를 돌려줄 요소 — 이펙트 시점엔 autoFocus가 이미 포커스를 옮긴 뒤라 첫 렌더에서 기억한다
  const [opener] = useState(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null),
  );
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    openModals.push(overlay);
    if (!overlay.contains(document.activeElement)) overlay.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      // defaultPrevented — 모달 안의 드롭다운 등이 이미 처리한 키, isComposing — 한글 조합을 취소하는 Esc
      if (openModals.at(-1) !== overlay || e.defaultPrevented || e.isComposing) return;

      if (e.key === 'Escape') {
        onEscapeRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;

      const items = Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0,
      );
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) {
        e.preventDefault();
        overlay.focus();
        return;
      }
      // 양 끝에서는 반대쪽으로 돌리고, 포커스가 모달 밖이나 오버레이 자체에 있으면 안으로 데려온다
      const active = document.activeElement;
      const outside = active === overlay || !overlay.contains(active);
      if (e.shiftKey && (outside || active === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      openModals.splice(openModals.indexOf(overlay), 1);
      // 실제로 닫혔고(개발 모드 StrictMode의 이펙트 재실행이 아니고), 이어서 열린 모달 등이
      // 이미 포커스를 가져가지 않았을 때만 돌려준다 — 아니면 autoFocus된 입력창의 포커스를 빼앗는다
      const focusIsFree = !document.activeElement || document.activeElement === document.body;
      if (!overlay.isConnected && focusIsFree && opener?.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [opener]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className={`fixed inset-0 ${zIndex} flex items-center justify-center p-4 bg-black/40 outline-none`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
