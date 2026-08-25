'use client';

import { useQuery } from '@tanstack/react-query';
import { nestApi } from '@/config/api.config';
import { useAuthStore } from '@/store/useAuthStore';

// 관리자 여부를 서버에 확인한다.
// JWT에는 role이 없다 — 토큰은 회수할 수 없어 권한 강등이 만료(7d)까지 반영되지 않기 때문에
// 서버가 매 요청 DB를 조회한다. 그래서 클라이언트도 토큰을 파싱하지 않고 서버에 물어본다.
//
// React Query로 캐시를 공유한다. Header는 모든 페이지에 있고 /admin에서는 AdminGate까지
// 같은 판정을 필요로 하는데, 캐시가 없으면 한 번의 페이지 로드에 /admin/me가 중복 호출된다.
//
// 반환값 null = 확인 중. 이 상태에서 '관리자 아님'으로 단정하면
// 새로고침 때마다 관리자 메뉴가 깜빡였다 나타난다.
export function useIsAdmin(): boolean | null {
  const token = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const { data, isPending } = useQuery({
    // 토큰이 바뀌면(재로그인·계정 전환) 다시 판정한다
    queryKey: ['isAdmin', token],
    queryFn: async () => {
      await nestApi.get('/admin/me');
      return true;
    },
    // sessionStorage 복원 전에는 token이 null이라 오판하므로 기다린다
    enabled: hasHydrated && !!token,
    // 권한은 세션 중 거의 바뀌지 않는다 — 창 포커스마다 재조회할 이유가 없다
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    // 403(관리자 아님)은 재시도해도 결과가 같다
    retry: false,
  });

  if (!hasHydrated) return null;
  if (!token) return false;
  if (isPending) return null;
  // 실패(403·401)는 '관리자 아님'으로 처리한다
  return data ?? false;
}
