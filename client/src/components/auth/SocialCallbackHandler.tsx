'use client';
import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { nestApi } from '@/config/api.config';

// 소셜 로그인 콜백 — 서버가 JWT 대신 1회용 코드(?code=)를 넘기고, 여기서 POST로 토큰과 바꾼다.
// 토큰이 주소창·브라우저 기록·Referer에 남지 않게 하기 위해서다
export default function SocialCallbackHandler() {
  const router = useRouter();
  const params = useSearchParams();
  const { setAuth } = useAuthStore();
  const { show } = useSnackbar();
  // 코드는 1회용 — 개발 모드(StrictMode)에서 effect가 두 번 돌면 두 번째 교환이 실패하므로 한 번만 보낸다
  const exchanged = useRef(false);

  useEffect(() => {
    if (exchanged.current) return;
    exchanged.current = true;

    const code = params.get('code');
    const fail = () => {
      show('소셜 로그인에 실패했습니다', 'error');
      router.replace('/login');
    };
    if (!code) {
      fail();
      return;
    }

    void nestApi
      .post<{ accessToken: string }>('/auth/social/exchange', { code })
      .then(({ data }) => {
        setAuth(data.accessToken);
        show('로그인되었습니다', 'success');
        router.replace('/');
      })
      .catch(fail);
  }, [params, setAuth, show, router]);

  return (
    <div className="min-h-[calc(100vh-180px)] flex items-center justify-center">
      <p className="text-sm text-[#0f172a]/65 dark:text-white/55">로그인 처리 중...</p>
    </div>
  );
}
