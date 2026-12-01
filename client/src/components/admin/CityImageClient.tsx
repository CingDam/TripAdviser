'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { RefreshCw } from 'lucide-react';
import Button from '@/components/common/Button';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { nestApi } from '@/config/api.config';
import type { CityDto } from '@/constants/cities';

// 도시 대표 사진 관리 — Pexels가 도시와 상관없는 사진(음료·다른 도시)을 붙였을 때 눈으로 보고 다시 받는다
export default function CityImageClient() {
  const { show } = useSnackbar();
  const [cities, setCities] = useState<CityDto[] | null>(null);
  // 다시 받는 중인 도시 번호 — 'all'이면 전체
  const [busy, setBusy] = useState<number | 'all' | null>(null);

  useEffect(() => {
    void nestApi
      .get<CityDto[]>('/city')
      .then((res) => setCities(res.data))
      .catch(() => show('도시 목록을 불러오지 못했습니다', 'error'));
  }, [show]);

  const refreshOne = async (cityNum: number) => {
    setBusy(cityNum);
    try {
      const { data } = await nestApi.patch<CityDto>(`/city/${cityNum}/image`);
      setCities((prev) => prev?.map((c) => (c.cityNum === cityNum ? { ...c, imageUrl: data.imageUrl } : c)) ?? null);
      show(`${data.cityName} 사진을 다시 받았습니다`, 'success');
    } catch {
      show('사진을 다시 받지 못했습니다', 'error');
    } finally {
      setBusy(null);
    }
  };

  const refreshAll = async () => {
    setBusy('all');
    try {
      const { data } = await nestApi.patch<{ updated: number; total: number }>('/city/images');
      const { data: fresh } = await nestApi.get<CityDto[]>('/city');
      setCities(fresh);
      show(`${data.total}곳 중 ${data.updated}곳의 사진을 바꿨습니다`, 'success');
    } catch {
      show('전체 사진을 다시 받지 못했습니다', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0f172a] dark:text-white/90">도시 사진</h1>
          <p className="mt-1 text-sm text-[#0f172a]/65 dark:text-white/55 break-keep">
            사진이 도시와 맞지 않으면 다시 받기를 누르세요. 영문 도시 이름으로 다시 검색합니다.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void refreshAll()} disabled={busy !== null}>
          <RefreshCw size={14} className={busy === 'all' ? 'animate-spin' : ''} aria-hidden />
          {busy === 'all' ? '전체 받는 중…' : '전체 다시 받기'}
        </Button>
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {cities === null &&
          Array.from({ length: 8 }).map((_, i) => (
            <li key={i} className="skeleton aspect-[4/3] rounded-2xl" />
          ))}
        {cities?.map((city) => (
          <li key={city.cityNum} className="flex flex-col gap-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#EEF3F8] dark:bg-[#2c2c2e]">
              {city.imageUrl ? (
                <Image src={city.imageUrl} alt={`${city.cityName} 대표 사진`} fill sizes="(min-width: 1024px) 240px, 45vw" className="object-cover" />
              ) : (
                <p className="absolute inset-0 flex items-center justify-center text-xs text-[#0f172a]/65 dark:text-white/55">사진 없음</p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-semibold text-[#0f172a] dark:text-white/90">
                {city.cityName} <span className="font-normal text-[#0f172a]/65 dark:text-white/55">{city.country}</span>
              </p>
              <Button variant="ghost" size="sm" onClick={() => void refreshOne(city.cityNum)} disabled={busy !== null}>
                {busy === city.cityNum ? '받는 중…' : '다시 받기'}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
