// Planit 서비스 워커 — 여행지에서 인터넷이 끊겨도 '한 번 열어 둔 공개 일정'은 다시 열리게 한다.
// 보관 대상은 일부러 좁게 둔다: 공개 일정 화면·공개 일정 API·빌드 정적 파일만.
// 로그인 사용자의 비공개 데이터(API 응답)는 이 기기 캐시에 남기지 않는다 — 같은 기기를 다른 사람이 쓸 수 있다
const VERSION = 'planit-v1';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  // 이전 버전 캐시 정리
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) => url.origin === self.location.origin && url.pathname.startsWith('/_next/static/');
const isPlanPage = (url) => url.origin === self.location.origin && /^\/plan\/view\/\d+\/?$/.test(url.pathname);
const isPublicPlanApi = (url) => /\/api\/plan\/public\/\d+\/?$/.test(url.pathname);

// 네트워크 우선 — 되면 최신으로 캐시를 갈고, 안 되면 마지막으로 본 것을 준다
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreVary: true });
    if (hit) return hit;
    throw err;
  }
}

// 캐시 우선 — 파일 이름에 해시가 들어간 빌드 파일은 내용이 바뀌지 않는다
async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (isStatic(url)) event.respondWith(cacheFirst(request));
  else if (isPlanPage(url) && request.mode === 'navigate') event.respondWith(networkFirst(request, PAGES));
  else if (isPublicPlanApi(url)) event.respondWith(networkFirst(request, PAGES));
});
