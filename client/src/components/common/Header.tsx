'use client';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Globe, Menu, X, Sun, Moon, UserCircle, LogOut, Bell, Heart, MessageSquare, ShieldCheck, ChevronRight } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useTheme } from './ThemeProvider';
import { useAuthStore } from '@/store/useAuthStore';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useSnackbar } from './SnackbarProvider';
import usePlanStore from '@/store/usePlanStore';
import { useNotification } from '@/hook/useNotification';
import { CitySearchModalContent } from '@/components/main/CitySearchModal';
import { buttonClass } from '@/components/common/buttonStyles';

const NAV_LINKS = [
  { label: '인기 여행지', href: '/cities' },
  { label: '커뮤니티', href: '/community' },
];

export const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [notiOpen, setNotiOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const notiRef = useRef<HTMLDivElement>(null);
  const { theme, toggle } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { token, userEmail, userName, clearAuth } = useAuthStore();
  // 관리자에게만 관리 메뉴를 노출 — 서버가 role을 판정한다 (JWT에는 role이 없다)
  const isAdmin = useIsAdmin();
  const { show } = useSnackbar();
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const savedDayPlans = usePlanStore((s) => s.savedDayPlans);
  const setShowExitGuard = usePlanStore((s) => s.setShowExitGuard);
  const { notifications, unreadCount, markAllRead, dismiss, clearAll } = useNotification();

  // localStorage hydration 후 인증 상태 표시 — SSR에서는 token이 null이므로 mounted 후에만 렌더
  useEffect(() => { setMounted(true); }, []);

  const isLoggedIn = mounted && !!token;

  // 플랜 페이지에서 날짜 또는 장소가 있을 때 로고 클릭 시 이탈 확인 모달 표시 — 저장 뒤 바뀐 게 없으면 묻지 않는다
  const isOnPlanPage = pathname === '/plan';
  const hasPlanData = isOnPlanPage && dayPlans.length > 0 && dayPlans !== savedDayPlans;

  const handleLogoClick = (e: React.MouseEvent) => {
    if (hasPlanData) {
      e.preventDefault();
      setShowExitGuard(true);
    }
  };

  const handleLogout = () => {
    clearAuth();
    show('로그아웃되었습니다', 'info');
    router.push('/');
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // 알림 드롭다운 바깥 클릭 시 닫기
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (notiRef.current && !notiRef.current.contains(e.target as Node)) {
        setNotiOpen(false);
      }
    };
    if (notiOpen) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [notiOpen]);

  return (
    <>
      <header className="sticky top-0 z-50 px-4 pt-3 pb-2">
        <div
          className={`
            max-w-6xl mx-auto flex items-center
            px-4 h-14 rounded-2xl transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300
            ${scrolled
              ? 'bg-white/90 dark:bg-black/75 backdrop-blur-2xl shadow-lg shadow-black/[0.06] dark:shadow-black/40 border border-[#DBEAFE]/70 dark:border-white/10'
              : 'bg-white/70 dark:bg-black/50 backdrop-blur-xl border border-[#DBEAFE]/40 dark:border-white/8'
            }
          `}
        >
          {/* 로고 — 플랜 페이지에서 장소가 있으면 이탈 확인 모달 트리거 */}
          <div className="flex-1">
            <Link href="/" onClick={handleLogoClick} className="flex items-center gap-2 w-fit">
              <div className="w-8 h-8 rounded-xl bg-[#2563EB] flex items-center justify-center">
                <Globe size={16} className="text-white" strokeWidth={2.5} />
              </div>
              <span className="text-[17px] font-black tracking-tight text-gray-900 dark:text-white select-none">
                Plan<span className="text-[#2563EB] dark:text-[#60A5FA]">it</span>
              </span>
            </Link>
          </div>

          {/* 데스크톱 네비게이션 — 가운데 고정 */}
          <nav className="hidden lg:flex items-center gap-0.5 bg-[#EFF6FF]/80 dark:bg-white/6 rounded-xl p-1">
            <button
              onClick={() => setCityModalOpen(true)}
              className="px-4 py-1.5 rounded-lg text-sm font-medium text-[#0f172a]/60 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white hover:bg-white dark:hover:bg-white/10 hover:shadow-sm transition-surface duration-200 cursor-pointer"
            >
              여행 계획
            </button>
            {NAV_LINKS.map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                className="px-4 py-1.5 rounded-lg text-sm font-medium text-[#0f172a]/60 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white hover:bg-white dark:hover:bg-white/10 hover:shadow-sm transition-surface duration-200"
              >
                {label}
              </Link>
            ))}
          </nav>

          {/* 우측 버튼 그룹 */}
          <div className="hidden lg:flex flex-1 items-center justify-end gap-1.5">
            {/* 다크모드 토글 */}
            <button
              onClick={toggle}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-[#0f172a]/65 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors duration-200 cursor-pointer"
              aria-label="테마 전환"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            {/* localStorage hydration 전에는 버튼 전체를 숨김 — 잠깐 로그인 버튼이 보이는 잔상 방지 */}
            {!mounted ? null : isLoggedIn ? (
              <>
                {/* 알림 벨 */}
                <div className="relative" ref={notiRef}>
                  <button
                    onClick={() => { setNotiOpen((v) => !v); if (!notiOpen) markAllRead(); }}
                    className="relative w-9 h-9 flex items-center justify-center rounded-xl text-[#0f172a]/65 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors duration-200 cursor-pointer"
                    aria-label="알림"
                  >
                    <Bell size={16} />
                    {unreadCount > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
                    )}
                  </button>

                  {notiOpen && (
                    <div className="absolute right-0 top-11 w-80 bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl border border-[#DBEAFE] dark:border-white/8 overflow-hidden z-50">
                      <div className="px-4 py-3 border-b border-[#DBEAFE]/50 dark:border-white/8 flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#0f172a] dark:text-white/90">알림</span>
                        {notifications.length > 0 && (
                          <button
                            type="button"
                            onClick={clearAll}
                            className="text-xs text-gray-500 dark:text-white/55 hover:text-gray-600 dark:hover:text-white/50 transition-colors cursor-pointer"
                          >
                            모두 지우기
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="py-10 flex flex-col items-center gap-2 text-gray-500 dark:text-white/55">
                            <Bell size={28} strokeWidth={1.5} />
                            <span className="text-xs">새 알림이 없습니다</span>
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <div
                              key={n.id}
                              className="group flex items-start gap-3 px-4 py-3 hover:bg-[#EFF6FF] dark:hover:bg-white/4 transition-colors cursor-pointer border-b border-[#DBEAFE]/30 dark:border-white/5 last:border-0"
                              onClick={() => { router.push(`/community/${n.communityNum}`); setNotiOpen(false); }}
                            >
                              <div className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${n.type === 'like' ? 'bg-red-100 dark:bg-red-500/15 text-red-500' : 'bg-[#DBEAFE] dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-[#60A5FA]'}`}>
                                {n.type === 'like' ? <Heart size={13} /> : <MessageSquare size={13} />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-[#0f172a]/70 dark:text-white/60 leading-relaxed">
                                  <span className="font-semibold text-[#0f172a] dark:text-white/90">{n.actorName}</span>
                                  {n.type === 'like' ? '님이 좋아요를 눌렀습니다' : '님이 댓글을 달았습니다'}
                                </p>
                                <p className="text-xs text-[#0f172a]/65 dark:text-white/55 truncate mt-0.5">{n.communityTitle}</p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); dismiss(n.id); }}
                                className="opacity-0 group-hover:opacity-100 text-gray-300 dark:text-white/55 hover:text-gray-500 dark:hover:text-white/50 transition-surface cursor-pointer"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 관리자에게만 보이는 관리 메뉴 — 숨김은 보안이 아니다.
                    /admin 직접 접근은 서버 RolesGuard가 막는다 */}
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors duration-200"
                  >
                    <ShieldCheck size={16} />
                    관리자
                  </Link>
                )}

                {/* 유저네임 클릭 시 마이페이지로 이동 */}
                <Link
                  href="/mypage"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm text-[#0f172a]/65 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors duration-200"
                >
                  <UserCircle size={16} />
                  {userName}
                </Link>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-sm font-medium text-[#0f172a]/65 dark:text-white/55 hover:text-red-500 dark:hover:text-red-400 hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors duration-200 cursor-pointer"
                >
                  <LogOut size={14} />
                  로그아웃
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-4 py-1.5 rounded-xl text-sm font-medium text-[#0f172a]/65 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors duration-200"
                >
                  로그인
                </Link>
                <Link
                  href="/signup"
                  className={buttonClass('primary', 'sm')}
                >
                  시작하기
                </Link>
              </>
            )}
          </div>

          {/* 모바일 우측 */}

          <div className="lg:hidden flex flex-1 items-center justify-end gap-1.5">
            <button
              onClick={toggle}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-[#0f172a]/65 dark:text-white/55 hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors cursor-pointer"
              aria-label="테마 전환"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? '메뉴 닫기' : '메뉴 열기'}
              aria-expanded={menuOpen}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-[#EFF6FF] dark:bg-white/8 text-[#0f172a]/60 dark:text-white/60 hover:bg-[#DBEAFE]/50 dark:hover:bg-white/12 transition-colors cursor-pointer"
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* 모바일 오버레이 메뉴 — 닫혀 있을 땐 inert로 탭 이동·화면낭독기에서 빠진다(투명도만 0이면 보이지 않는 링크에 포커스가 간다) */}
      <div
        inert={!menuOpen}
        className={`
          fixed inset-0 z-40 lg:hidden transition-opacity duration-200
          ${menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}
        `}
      >
        <div
          className="absolute inset-0 bg-black/10 dark:bg-black/50 backdrop-blur-sm"
          onClick={() => setMenuOpen(false)}
        />

        <div
          role="navigation"
          aria-label="모바일 메뉴"
          className={`
            absolute top-[72px] left-4 right-4 rounded-2xl overflow-hidden
            bg-white/97 dark:bg-[#2c2c2e]/95 backdrop-blur-2xl
            border border-[#DBEAFE]/60 dark:border-white/10
            shadow-2xl shadow-black/8 dark:shadow-black/60
            transition-[translate,opacity] duration-200
            ${menuOpen ? 'translate-y-0 opacity-100' : '-translate-y-3 motion-reduce:translate-y-0 opacity-0'}
          `}
        >
          <div className="p-2.5 flex flex-col gap-0.5">
            <button
              onClick={() => { setMenuOpen(false); setCityModalOpen(true); }}
              className="px-4 py-3 rounded-xl text-sm font-medium text-[#0f172a]/60 dark:text-white/60 hover:text-[#0f172a] dark:hover:text-white hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors text-left cursor-pointer"
            >
              여행 계획
            </button>
            {NAV_LINKS.map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="px-4 py-3 rounded-xl text-sm font-medium text-[#0f172a]/60 dark:text-white/60 hover:text-[#0f172a] dark:hover:text-white hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors"
              >
                {label}
              </Link>
            ))}
          </div>
          {/* 관리자 메뉴는 별도 행 — 로그인/마이페이지 행과 섞이지 않게 한다 */}
          {mounted && isLoggedIn && isAdmin && (
            <div className="px-2.5 pt-2 border-t border-[#DBEAFE]/50 dark:border-white/8">
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors"
              >
                <ShieldCheck size={15} />
                관리자 페이지
              </Link>
            </div>
          )}
          <div className={`px-2.5 pb-2.5 flex gap-2 border-t border-[#DBEAFE]/50 dark:border-white/8 pt-2 ${isLoggedIn ? 'flex-col' : ''}`}>
            {!mounted ? null : isLoggedIn ? (
              <>
                {/* 계정 행 — 이메일만 있으면 눌러서 어디로 가는지 알 수 없어 '마이페이지'를 제목으로, 이메일은 보조로 둔다 */}
                <Link
                  href="/mypage"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-3 min-h-14 rounded-xl hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors group"
                >
                  <UserCircle size={22} className="flex-shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-[#0f172a] dark:text-white/90">마이페이지</span>
                    <span className="block text-xs text-[#0f172a]/65 dark:text-white/55 truncate">{userEmail} · 내 일정·프로필</span>
                  </span>
                  <ChevronRight size={16} className="flex-shrink-0 text-[#0f172a]/65 dark:text-white/55 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA]" />
                </Link>
                <button
                  onClick={() => { setMenuOpen(false); handleLogout(); }}
                  className="min-h-11 py-2.5 text-center rounded-xl text-sm font-semibold border border-[#DBEAFE] dark:border-white/10 text-red-500 dark:text-red-400 hover:border-red-300 dark:hover:border-red-500/40 transition-colors cursor-pointer"
                >
                  로그아웃
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 py-2.5 text-center rounded-xl text-sm font-semibold border border-[#DBEAFE] dark:border-white/10 text-[#0f172a]/60 dark:text-white/60 hover:border-[#2563EB] dark:hover:border-white/20 hover:text-[#0f172a] dark:hover:text-white transition-colors"
                >
                  로그인
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMenuOpen(false)}
                  className={`flex-1 ${buttonClass('primary', 'md')}`}
                >
                  시작하기
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      <CitySearchModalContent isOpen={cityModalOpen} onClose={() => setCityModalOpen(false)} />
    </>
  );
};
