// 기기의 '동작 줄이기' 설정 — 부드러운 스크롤·Lottie처럼 CSS 미디어 쿼리로 끌 수 없는 JS 움직임에 쓴다
export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
