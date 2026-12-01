'use client';
import { useState } from 'react';
import { REGION_FILTERS, type CityDto } from '@/constants/cities';
import CityPhotoCard, { cityPlanHref } from '@/components/common/CityPhotoCard';

const CitiesClient = ({ cities }: { cities: CityDto[] }) => {
  const [activeRegion, setActiveRegion] = useState<string>('전체');

  // 지역별 도시 수 — 0곳인 지역은 눌러도 빈 화면이라 탭에서 뺀다
  const regions = REGION_FILTERS.map((region) => ({
    ...region,
    count: region.countries === null
      ? cities.length
      : cities.filter((c) => region.countries!.includes(c.country)).length,
  })).filter((region) => region.countries === null || region.count > 0);

  const filtered = activeRegion === '전체'
    ? cities
    : cities.filter((city) => {
        const region = REGION_FILTERS.find((r) => r.label === activeRegion);
        return region?.countries?.includes(city.country) ?? false;
      });

  return (
    <div>
      {/* 지역 필터 탭 */}
      <div className="flex gap-2 flex-wrap mb-8">
        {regions.map((region) => (
          <button
            key={region.label}
            onClick={() => setActiveRegion(region.label)}
            aria-pressed={activeRegion === region.label}
            className={`min-h-10 px-4 py-1.5 rounded-full text-sm font-semibold border transition-colors cursor-pointer
              ${activeRegion === region.label
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'border-gray-200 dark:border-white/10 text-[#0f172a]/70 dark:text-white/60 hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:border-[#60A5FA]/60 dark:hover:text-[#60A5FA]'
              }`}
          >
            {region.label}
            <span className={`ml-1.5 text-xs ${activeRegion === region.label ? 'text-white/70' : 'text-gray-500 dark:text-white/55'}`}>
              {region.count}
            </span>
          </button>
        ))}
      </div>

      {/* 도시 그리드 */}
      {filtered.length === 0 ? (
        <p className="py-20 text-center text-sm text-[#0f172a]/65 dark:text-white/55">해당 지역의 도시가 없어요</p>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-5">
          {filtered.map((city, i) => (
            <li key={city.cityNum}>
              <CityPhotoCard
                city={city}
                href={cityPlanHref(city)}
                size="md"
                priority={i < 4}
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CitiesClient;
