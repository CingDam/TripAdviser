import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { CityDto } from '@/constants/cities';
import CityPhotoCard, { cityPlanHref } from '@/components/common/CityPhotoCard';
import AutoRail from '@/components/common/AutoRail';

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

        {/* 한 장씩 넘어가는 가로 목록 — 멈춤·손으로 넘기기·동작 줄이기는 AutoRail이 처리 */}
        <AutoRail label="일정이 많이 만들어진 도시 목록">
          {preview.map((city, i) => (
            <li key={city.cityNum} className="snap-start shrink-0 w-[240px] sm:w-[270px] lg:w-[296px]">
              <CityPhotoCard
                city={city}
                href={cityPlanHref(city)}
                size="lg"
                priority={i < 2}
                sizes="300px"
              />
            </li>
          ))}
        </AutoRail>
      </div>
    </section>
  );
};

export default PopularCities;
