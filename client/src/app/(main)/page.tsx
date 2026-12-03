import HeroBanner from '@/components/main/HeroBanner';
import HowItWorks from '@/components/main/HowItWorks';
import LatestUpdate from '@/components/main/LatestUpdate';
import PopularCities from '@/components/main/PopularCities';
import ExchangeRate from '@/components/main/ExchangeRate';
import Community from '@/components/main/Community';
import PublicPlans from '@/components/main/PublicPlans';
import FAQ from '@/components/main/FAQ';
import { getCities } from '@/lib/cities';

// 첫 화면 사진은 일정 모형과 같은 도시(도쿄) — 목록에 없으면 사진 없이 모형만
const HERO_PHOTO_CITY = '도쿄';

export default async function Home() {
  const cities = await getCities();
  const photoCity = cities.find((c) => c.cityName === HERO_PHOTO_CITY && c.imageUrl) ?? null;

  return (
    <>
      {/* 새 소식은 첫 화면 맨 위 — 첫 화면(히어로)이 화면보다 길어 아래에 두면 스크롤해야 보인다 */}
      <LatestUpdate />
      <HeroBanner photoCity={photoCity} />
      <HowItWorks />
      <PopularCities cities={cities} />
      <PublicPlans />
      <Community />
      <FAQ />
      <ExchangeRate />
    </>
  );
}
