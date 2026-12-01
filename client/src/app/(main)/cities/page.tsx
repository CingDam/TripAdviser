import CitiesClient from '@/components/main/CitiesClient';
import { getCities } from '@/lib/cities';

const CitiesPage = async () => {
  const cities = await getCities();

  return (
    <div className="min-h-screen bg-white dark:bg-[#1c1c1e]">
      <div className="max-w-7xl mx-auto px-4 pt-12 pb-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#0f172a] dark:text-white">
            여행지 {cities.length > 0 && <span className="text-[#2563EB] dark:text-[#60A5FA]">{cities.length}곳</span>}
          </h1>
          <p className="text-[#0f172a]/65 dark:text-white/55 break-keep">
            도시를 누르면 바로 그 도시의 일정 만들기로 이어져요.
          </p>
        </div>

        <CitiesClient cities={cities} />
      </div>
    </div>
  );
};

export default CitiesPage;
