import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { CityDto } from '@/constants/cities';
import CityPhotoCard, { cityPlanHref } from '@/components/common/CityPhotoCard';

// 메인에 보여줄 최대 도시 수 — 가로로 넘겨 보는 목록이라 한 화면(4장)보다 조금 많게
const PREVIEW_COUNT = 10;

// 일정이 많이 만들어진 도시 — 가로 스크롤 사진 목록. 순서는 DB 정렬(plan_count DESC)을 그대로 쓴다
const PopularCities = ({ cities }: { cities: CityDto[] }) => {
  // 보여줄 도시가 없으면 빈 섹션 대신 아무것도 렌더하지 않는다
  if (cities.length === 0) return null;
  const preview = cities.slice(0, PREVIEW_COUNT);

  return (
    <section id="popular" className="py-20 bg-white dark:bg-[#1c1c1e]">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-end justify-between gap-4 mb-8">
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">
            일정이 많이 만들어진 도시
          </h2>
          <Link
            href="/cities"
            className="shrink-0 inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] transition-colors"
          >
            전체 {cities.length}곳
            <ArrowRight size={15} />
          </Link>
        </div>

        {/* 가로 스크롤 — 카드 너비는 고정, 한쪽 끝이 잘려 보여 넘길 수 있다는 걸 알린다 */}
        <ul className="-mx-4 px-4 flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 pb-2 [scrollbar-width:thin]">
          {preview.map((city, i) => (
            <li key={city.cityNum} className="snap-start shrink-0 w-[68%] sm:w-[42%] md:w-[30%] lg:w-[23.5%]">
              <CityPhotoCard
                city={city}
                href={cityPlanHref(city)}
                size="lg"
                priority={i < 2}
                sizes="(max-width: 640px) 68vw, (max-width: 768px) 42vw, (max-width: 1024px) 30vw, 300px"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default PopularCities;
