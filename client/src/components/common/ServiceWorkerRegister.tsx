'use client';

import { useEffect } from 'react';

// 운영 빌드에서만 서비스 워커를 등록한다 — 개발 서버에서는 오래된 파일을 붙잡아 화면 갱신(HMR)을 방해한다
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* 등록 실패해도 사이트는 그대로 동작 — 오프라인 보기만 빠진다 */
    });
  }, []);
  return null;
}
