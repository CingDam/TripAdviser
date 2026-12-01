'use client';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

// 10분 주기 갱신 — 실시간 환율 API(open.er-api.com) 과호출 방지, 라우트에서도 10분 캐시
const REFRESH_INTERVAL_MS = 600_000;
const CURRENCIES = [
  { code: 'USD', name: '미국 달러', flag: '🇺🇸' },
  { code: 'JPY', name: '일본 엔 (100)', flag: '🇯🇵' },
  { code: 'EUR', name: '유로', flag: '🇪🇺' },
  { code: 'GBP', name: '영국 파운드', flag: '🇬🇧' },
  { code: 'THB', name: '태국 바트', flag: '🇹🇭' },
  { code: 'CNH', name: '중국 위안화', flag: '🇨🇳' },
];

interface Rate {
  code: string;
  rate: string; // 문자열로 받아 처리 (콤마 포함 가능성)
}

const ExchangeRate = () => {
  const [rates, setRates] = useState<Rate[]>([]);
  const [updatedAt, setUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchRates = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/exchange');
      if (!res.ok) throw new Error('데이터 없음');

      const { rates, date } = await res.json();

      const parsed = CURRENCIES.map((curr) => ({
        code: curr.code,
        rate: rates[curr.code] ?? '-',
      }));

      setRates(parsed);
      setUpdatedAt(date ?? new Date().toLocaleDateString('ko-KR'));
    } catch (error) {
      console.error("환율 로드 실패:", error);
      setRates(CURRENCIES.map((curr) => ({ code: curr.code, rate: '-' })));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRates();
    const interval = setInterval(fetchRates, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []); // 마운트 1회만 실행 — fetchRates는 외부 상태 의존 없음

  // 불러오기에 실패해 값이 하나도 없으면 '-' 칸만 늘어놓지 않고 섹션을 숨긴다
  const hasValue = rates.some(({ rate }) => rate !== '-' && rate !== '0');
  if (!loading && !hasValue) return null;

  return (
    <section className="py-14 bg-white dark:bg-[#1c1c1e] border-t border-[#0f172a]/10 dark:border-white/10">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 mb-6">
          <h2 className="text-xl font-bold text-[#0f172a] dark:text-white">오늘의 환율</h2>
          <div className="flex items-center gap-3 text-xs text-[#0f172a]/65 dark:text-white/55">
            <span>참고용 — 실제 거래 환율과 다를 수 있어요</span>
            <button
              onClick={fetchRates}
              disabled={loading}
              className="flex items-center gap-1.5 min-h-11 px-2 -mr-2 hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden />
              {updatedAt ? `${updatedAt} 갱신` : '불러오는 중'}
            </button>
          </div>
        </div>

        {/* 표처럼 한 줄 — 카드 대신 구분선, 숫자는 자리 맞춤 */}
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-[#0f172a]/10 dark:divide-white/10 lg:divide-x border-y border-[#0f172a]/10 dark:border-white/10">
          {rates.length === 0 && loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="py-4 lg:px-4 first:lg:pl-0"><div className="skeleton h-10 w-24 rounded-lg" /></div>
              ))
            : rates.map(({ code, rate }) => {
                const currency = CURRENCIES.find((c) => c.code === code)!;
                return (
                  <div key={code} className="py-4 lg:px-4 first:lg:pl-0">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold text-[#0f172a]/65 dark:text-white/55">
                      <span aria-hidden>{currency.flag}</span>
                      {currency.name}
                    </dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-[#0f172a] dark:text-white">
                      {rate === '-' || rate === '0' ? '-' : `₩${rate}`}
                    </dd>
                  </div>
                );
              })}
        </dl>
      </div>
    </section>
  );
};

export default ExchangeRate;
