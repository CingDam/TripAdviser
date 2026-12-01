import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getPublicPlanMeta, nightsDays } from '@/lib/publicMeta';

// 공유 링크 미리보기 이미지(1200×630) — 도시 사진 위에 일정 이름과 '3박 4일 · 장소 12곳'.
// 메신저·SNS가 이 주소를 긁어가 카드로 보여준다
export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Planit 여행 일정 미리보기';

// 이미지 렌더러(satori)는 woff2를 못 읽고, 기본 글꼴엔 한글이 없어 네모로 나온다 — Pretendard OTF를 직접 넘긴다.
// 요청마다 디스크를 읽지 않게 모듈 수준에서 한 번만 읽는다
const FONT_DIR = path.join(process.cwd(), 'node_modules/pretendard/dist/public/static');
const fonts = Promise.all([
  readFile(path.join(FONT_DIR, 'Pretendard-Bold.otf')),
  readFile(path.join(FONT_DIR, 'Pretendard-ExtraBold.otf')),
]);

const BRAND = '#2563EB';

export default async function Image({ params }: { params: Promise<{ planNum: string }> }) {
  const { planNum } = await params;
  const [plan, [bold, extraBold]] = await Promise.all([getPublicPlanMeta(Number(planNum)), fonts]);

  const title = plan?.planName ?? 'Planit 여행 일정';
  const facts = plan
    ? [nightsDays(plan.startDate, plan.endDate), `장소 ${plan.dayPlans.length}곳`].filter(Boolean)
    : ['도시와 날짜만 고르면 동선까지'];
  // 이미지 렌더러가 직접 내려받으므로 절대 주소만 쓴다(상대 경로면 렌더 전체가 실패)
  const raw = plan?.city?.imageUrl ?? null;
  const photo = raw && /^https?:\/\//.test(raw) ? raw : null;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#0f172a', fontFamily: 'Pretendard' }}>
        {photo && (
          <img src={photo} alt="" width={1200} height={630} style={{ position: 'absolute', top: 0, left: 0, width: 1200, height: 630, objectFit: 'cover' }} />
        )}
        {/* 글자 읽기용 — 로고가 있는 위쪽과 제목이 있는 아래쪽을 어둡게. 이 렌더러는 background 단축 속성의 그라데이션을 무시해 backgroundImage로 쓴다 */}
        <div style={{ position: 'absolute', top: 0, left: 0, width: 1200, height: 630, display: 'flex', backgroundImage: 'linear-gradient(180deg, rgba(15,23,42,0.55) 0%, rgba(15,23,42,0.35) 35%, rgba(15,23,42,0.92) 100%)' }} />

        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', padding: '56px 64px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 48, height: 48, borderRadius: 14, background: BRAND, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 28, fontWeight: 800 }}>P</div>
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: 'white' }}>
              Plan<span style={{ color: '#93C5FD' }}>it</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {plan?.city && (
              <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: '#BFDBFE' }}>
                {plan.city.cityName} · {plan.city.country}
              </div>
            )}
            <div style={{ display: 'flex', fontSize: title.length > 16 ? 64 : 80, fontWeight: 800, color: 'white', letterSpacing: '-0.03em', lineHeight: 1.1 }}>
              {title}
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              {facts.map((f) => (
                <div key={f} style={{ display: 'flex', padding: '10px 20px', borderRadius: 999, background: 'rgba(255,255,255,0.16)', color: 'white', fontSize: 28, fontWeight: 700 }}>
                  {f}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Pretendard', data: bold, weight: 700, style: 'normal' },
        { name: 'Pretendard', data: extraBold, weight: 800, style: 'normal' },
      ],
    },
  );
}
