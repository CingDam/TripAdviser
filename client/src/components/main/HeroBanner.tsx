import Image from 'next/image';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import NewPlanLink from '@/components/common/NewPlanLink';
import PlanPreview from './PlanPreview';
import { buttonClass } from '@/components/common/buttonStyles';
import type { CityDto } from '@/constants/cities';

// 첫 화면 — 왼쪽은 무엇을 하는 서비스인지, 오른쪽은 실제 여행지 사진 위에 일정 화면 모형.
// 사진은 모형의 도시(도쿄)와 같은 도시의 사진(DB imageUrl, Pexels)을 쓴다 — 다른 도시 사진이면 모형과 어긋난다.
// 사진이 없으면(도시 목록 실패·이미지 없음) 모형만 보여준다. 등장 효과는 로드 시 한 번(hero-animate)뿐
const HeroBanner = ({ photoCity }: { photoCity: CityDto | null }) => {
  const photo = photoCity?.imageUrl ?? null;

  return (
    <section className="bg-white dark:bg-[#1c1c1e] text-[#0f172a] dark:text-white">
      <div className="max-w-7xl mx-auto px-4 pt-10 pb-16 md:pt-14 lg:min-h-[calc(100dvh-76px)] grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-12 lg:gap-10 items-center">

        {/* 왼쪽: 카테고리·사용자를 말하는 제목 + 확실한 사실 하나 + 행동 */}
        <div className="flex flex-col gap-7">
          <h1
            className="hero-animate text-[2.4rem] sm:text-6xl lg:text-[3.4rem] xl:text-[3.9rem] font-extrabold leading-[1.1] tracking-[-0.035em]"
            style={{ animationDelay: '0ms' }}
          >
            도시와 날짜만 고르면<br />
            동선까지 짜주는<br />
            <span className="text-[#2563EB] dark:text-[#60A5FA]">여행 일정 플래너</span>
          </h1>

          <p
            className="hero-animate break-keep text-base md:text-lg text-[#0f172a]/65 dark:text-white/60 max-w-md leading-relaxed"
            style={{ animationDelay: '100ms' }}
          >
            가고 싶은 곳을 날짜에 담으면 AI가 오전·점심·저녁 시간대에 맞춰 순서를 정하고,
            장소 사이를 걸어갈지 전철·버스를 탈지 함께 표시해 드려요.
          </p>

          <div className="hero-animate flex flex-col sm:flex-row gap-3" style={{ animationDelay: '200ms' }}>
            <NewPlanLink className={buttonClass('primary', 'xl')}>
              <MapPin size={16} />
              지금 일정 만들기
            </NewPlanLink>
            <Link href="/cities" className={`${buttonClass('secondary', 'xl')} bg-white dark:bg-transparent`}>
              여행지 둘러보기
            </Link>
          </div>

          <p className="hero-animate text-sm text-[#0f172a]/65 dark:text-white/55" style={{ animationDelay: '260ms' }}>
            로그인 없이 일정을 만들고, 저장할 때만 로그인하면 돼요.
          </p>
        </div>

        {/* 오른쪽: 사진(뒤) + 일정 모형(앞) — 사진은 넓은 화면에서만 */}
        <div className="hero-animate relative lg:pt-12 lg:pb-16" style={{ animationDelay: '140ms' }}>
          {photo && (
            <div className="hidden lg:block absolute right-0 inset-y-0 w-[72%] rounded-[28px] overflow-hidden bg-[#EEF3F8] dark:bg-[#2c2c2e]">
              <Image
                src={photo}
                alt={`${photoCity!.cityName} 풍경`}
                fill
                priority
                sizes="(min-width: 1024px) 42vw, 1px"
                className="object-cover"
              />
            </div>
          )}
          <div className={`relative ${photo ? 'lg:w-[88%]' : ''}`}>
            <PlanPreview />
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroBanner;
