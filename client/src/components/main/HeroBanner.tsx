import Link from 'next/link';
import CitySearchModal from './CitySearchModal';
import PlanPreview from './PlanPreview';
import { buttonClass } from '@/components/common/buttonStyles';

// 첫 화면 = 무엇을 하는 서비스인지 + 실제 일정 화면.
// 장식(블러·노이즈·그라데이션 글자) 대신 제품 화면을 보여준다. 등장 효과는 로드 시 한 번(hero-animate)뿐.
// 높이: 헤더(약 76px)를 뺀 첫 화면을 채운다.
const HeroBanner = () => {
  return (
    <section className="bg-[#F8FAFF] dark:bg-[#1c1c1e] text-[#0f172a] dark:text-white border-b border-[#DBEAFE]/60 dark:border-white/8">
      <div className="max-w-7xl mx-auto px-4 py-12 md:py-16 lg:min-h-[calc(100dvh-76px)] grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-10 lg:gap-14 items-center">

        {/* 왼쪽: 카테고리·사용자를 말하는 제목 + 확실한 사실 하나 + 행동 */}
        <div className="flex flex-col gap-6">
          <h1
            className="hero-animate text-[2.1rem] sm:text-5xl xl:text-[3.6rem] font-extrabold leading-[1.15] tracking-tight"
            style={{ animationDelay: '0ms' }}
          >
            도시와 날짜만 고르면<br />
            동선까지 짜주는<br />
            <span className="text-[#2563EB] dark:text-[#60A5FA]">여행 일정 플래너</span>
          </h1>

          <p
            className="hero-animate break-keep text-base md:text-lg text-[#0f172a]/60 dark:text-white/55 max-w-md leading-relaxed"
            style={{ animationDelay: '100ms' }}
          >
            가고 싶은 곳을 날짜에 담으면 AI가 오전·점심·저녁 시간대에 맞춰 순서를 정하고,
            장소 사이를 걸어갈지 전철·버스를 탈지 함께 표시해 드려요.
          </p>

          <div
            className="hero-animate flex flex-col sm:flex-row gap-3"
            style={{ animationDelay: '200ms' }}
          >
            <CitySearchModal />
            <Link href="/cities" className={`${buttonClass('secondary', 'xl')} bg-white dark:bg-transparent`}>
              여행지 둘러보기
            </Link>
          </div>

          <p
            className="hero-animate text-sm text-[#0f172a]/65 dark:text-white/55"
            style={{ animationDelay: '260ms' }}
          >
            로그인 없이 일정을 만들고, 저장할 때만 로그인하면 돼요.
          </p>
        </div>

        {/* 오른쪽: 실제 일정 화면 모형 */}
        <div className="hero-animate" style={{ animationDelay: '160ms' }}>
          <PlanPreview />
        </div>
      </div>
    </section>
  );
};

export default HeroBanner;
