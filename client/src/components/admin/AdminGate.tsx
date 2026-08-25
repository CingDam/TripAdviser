'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldOff } from 'lucide-react';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useAuthStore } from '@/store/useAuthStore';

// 관리자 여부를 서버에 확인한 뒤 children을 렌더한다.
// 이 가드는 UX용이다 — 실제 차단은 서버 RolesGuard가 한다.
// 여기를 우회해도 API가 403을 주므로 데이터는 노출되지 않는다.
export default function AdminGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const allowed = useIsAdmin();

  useEffect(() => {
    // 미로그인은 권한 안내가 아니라 로그인 페이지로 보낸다
    // 복원 전에는 token이 null이라 오판하므로 hasHydrated를 기다린다
    if (hasHydrated && !token) router.replace('/login');
  }, [hasHydrated, token, router]);

  if (allowed === null) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <div className="h-8 w-48 rounded-xl bg-gray-200 dark:bg-white/10 animate-pulse" />
        <div className="mt-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-gray-200 dark:bg-white/10 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-24 text-center">
        <ShieldOff
          size={48}
          aria-hidden="true"
          className="mx-auto mb-4 text-[#0f172a]/25 dark:text-white/20"
        />
        <h1 className="text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white/90">
          접근 권한이 없습니다
        </h1>
        <p className="mt-2 text-sm text-[#0f172a]/50 dark:text-white/30">
          관리자만 볼 수 있는 페이지입니다.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
