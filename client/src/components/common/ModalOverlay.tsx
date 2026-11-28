'use client';
import { createPortal } from 'react-dom';

// 화면 전체 모달 오버레이 — body로 포탈 + fixed.
// 일정 페이지의 모달들이 패널(absolute, overflow-hidden, 데스크톱 280px 안팎) 안에서
// absolute로 그려지면 모바일에선 헤더~하단 탭바 사이 높이로, 데스크톱에선 패널 폭으로 잘렸다.
// p-4로 화면 가장자리 여백을 두고, 카드 쪽에서 w-full max-w-[..] max-h-full로 화면 안에 맞춘다
export default function ModalOverlay({
  children,
  onClose,
  zIndex = 'z-[200]',
}: {
  children: React.ReactNode;
  // 바깥(어두운 배경) 클릭 시 닫기 — 생략하면 바깥 클릭으로 닫히지 않는다
  onClose?: () => void;
  zIndex?: string;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className={`fixed inset-0 ${zIndex} flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm`}
      onClick={onClose}
    >
      {children}
    </div>,
    document.body,
  );
}
