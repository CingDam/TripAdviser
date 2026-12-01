import HeroBanner from '@/components/main/HeroBanner';
import HowItWorks from '@/components/main/HowItWorks';
import PopularCities from '@/components/main/PopularCities';
import ExchangeRate from '@/components/main/ExchangeRate';
import Community from '@/components/main/Community';
import FAQ from '@/components/main/FAQ';

export default function Home() {
  return (
    <main>
      <HeroBanner />
      <HowItWorks />
      <PopularCities />
      <Community />
      <ExchangeRate />
      <FAQ />
    </main>
  );
}
