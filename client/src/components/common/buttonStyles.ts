// 버튼 스타일 단일 출처 — <Button>과 버튼 모양 <a>·<Link>가 같은 규칙을 쓴다
// 'use client' 없이 두어 서버 컴포넌트(PopularCities 등)에서도 import 가능
export type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type Size = 'sm' | 'md' | 'lg';

// variant별 스타일 — 라이트/다크 모드 통일 기준
// primary: 주요 액션 (저장, 검색, 추가)
// secondary: 보조 액션
// ghost: 최소 강조 (취소, 닫기)
// danger: 삭제·초기화
export const VARIANT_STYLES: Record<Variant, string> = {
  primary:   'bg-[#2563EB] text-white hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:text-white dark:hover:bg-[#1D4ED8]',
  secondary: 'border border-[#DBEAFE] text-[#0f172a]/70 hover:bg-[#EFF6FF] dark:border-white/10 dark:text-white/50 dark:hover:bg-white/8',
  ghost:     'text-[#0f172a]/65 hover:text-[#0f172a] hover:bg-[#EFF6FF] dark:text-white/55 dark:hover:text-white/70 dark:hover:bg-white/8',
  danger:    'border border-[#DBEAFE] text-[#0f172a]/65 hover:border-red-300 hover:text-red-500 dark:border-white/10 dark:text-white/55 dark:hover:border-red-500/40 dark:hover:text-red-400',
};

export const SIZE_STYLES: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-xl',
  md: 'px-4 py-2 text-sm rounded-xl',
  lg: 'px-5 py-2.5 text-sm rounded-xl',
};

// <a>·<Link>를 버튼 모양으로 쓸 때 — 페이지마다 버튼 클래스를 새로 쓰지 않도록 같은 규칙을 공유한다
export const BASE_STYLES =
  'inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-press active:scale-[0.97] cursor-pointer';

// 첫 화면처럼 큰 행동 유도용 크기 — 페이지 전체에서 이 하나만 쓴다
const SIZE_STYLES_XL = 'px-6 py-3.5 text-sm rounded-xl';

export const buttonClass = (variant: Variant = 'primary', size: Size | 'xl' = 'md'): string =>
  `${BASE_STYLES} ${VARIANT_STYLES[variant]} ${size === 'xl' ? SIZE_STYLES_XL : SIZE_STYLES[size]}`;
