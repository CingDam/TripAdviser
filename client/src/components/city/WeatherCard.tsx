'use client';
import { useEffect, useState } from 'react';
import Lottie from 'lottie-react';
import { Wind } from 'lucide-react';
import { prefersReducedMotion } from '@/utils/motion';
import type { WeatherData } from './cityHubTypes';
import { formatDayLabel, getWeatherInfo } from './cityHubUtils';

// ── 날씨 애니메이션 로더 ────────────────────────────────────────────────────
// lottie-react는 animationData(객체)만 타입으로 노출 — path는 fetch로 직접 로드

function WeatherAnimation({ src }: { src: string }) {
  const [animData, setAnimData] = useState<object | null>(null);

  useEffect(() => {
    void fetch(src)
      .then((r) => r.json() as Promise<object>)
      .then(setAnimData)
      .catch(() => {});
  }, [src]);

  if (!animData) return <div className="w-28 h-28" />;
  // 움직임 줄이기 설정이면 첫 장면만 보여준다
  const animate = !prefersReducedMotion();
  return <Lottie animationData={animData} loop={animate} autoplay={animate} />;
}

// ── 날씨 스켈레톤 ───────────────────────────────────────────────────────────

export function WeatherCardSkeleton() {
  return (
    <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl overflow-hidden border border-gray-100 dark:border-white/8">
      <div className="flex flex-col items-center px-5 pt-6 pb-5">
        <div className="skeleton h-3 w-20 rounded-full" />
        <div className="skeleton w-28 h-28 rounded-full mt-3" />
        <div className="skeleton h-4 w-16 rounded-full mt-3" />
        <div className="skeleton h-10 w-32 rounded-2xl mt-2" />
      </div>
      <div className="border-t border-gray-100 dark:border-white/8 px-5 py-4">
        <div className="skeleton h-3 w-16 rounded-full mb-4" />
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="skeleton h-7 w-full rounded-xl mb-2" />
        ))}
      </div>
    </div>
  );
}

// ── 날씨 카드 ───────────────────────────────────────────────────────────────

export default function WeatherCard({ weather }: { weather: WeatherData }) {
  const { current, daily } = weather;
  const { label, animation } = getWeatherInfo(current.weatherCode, current.isDay);
  const today = daily[0];

  return (
    <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl overflow-hidden border border-gray-100 dark:border-white/8 shadow-sm">

      {/* 오늘 날씨 */}
      <div className={`flex flex-col items-center px-5 pt-6 pb-5 bg-gradient-to-b ${
        current.isDay
          ? 'from-sky-50 to-white dark:from-sky-950/20 dark:to-transparent'
          : 'from-slate-100 to-white dark:from-slate-900/40 dark:to-transparent'
      }`}>
        <p className="text-xs font-semibold text-gray-500 dark:text-white/55">
          오늘 날씨
        </p>

        {/* 날씨 애니메이션 */}
        <div className="w-28 h-28 mt-2">
          <WeatherAnimation src={animation} />
        </div>

        {/* 날씨 설명 */}
        <p className="text-sm font-semibold text-gray-600 dark:text-white/60 mt-1">
          {label}
        </p>

        {/* 현재 기온 — current_weather.temperature */}
        <div className="flex items-end gap-2 mt-2">
          <span className="text-5xl font-bold text-gray-900 dark:text-white/90 tracking-tight">
            {current.temperature}°
          </span>
        </div>

        {/* 최고·최저 + 풍속 */}
        <div className="flex items-center gap-3 mt-2 text-xs text-gray-500 dark:text-white/55">
          <span>최고 <strong className="text-gray-700 dark:text-white/60">{today.max}°</strong></span>
          <span className="text-gray-200 dark:text-white/10">|</span>
          <span>최저 <strong className="text-gray-700 dark:text-white/60">{today.min}°</strong></span>
          <span className="text-gray-200 dark:text-white/10">|</span>
          <span className="flex items-center gap-0.5">
            <Wind size={11} />
            {current.windspeed} km/h
          </span>
        </div>
      </div>

      {/* 주간 날씨 */}
      <div className="border-t border-gray-100 dark:border-white/8 px-5 py-4">
        <p className="text-xs font-semibold text-gray-500 dark:text-white/55 mb-3">
          주간 날씨
        </p>
        <div className="flex flex-col">
          {daily.map((day, i) => {
            // 주간 예보는 낮 기준 이모지 사용
            const { emoji, label: dayLabel } = getWeatherInfo(day.weatherCode, true);
            const isToday = i === 0;
            return (
              <div
                key={day.date}
                className={`flex items-center gap-3 py-2 ${
                  i < daily.length - 1 ? 'border-b border-gray-50 dark:border-white/5' : ''
                }`}
              >
                <span className={`text-xs w-10 flex-shrink-0 ${
                  isToday
                    ? 'font-bold text-[#2563EB] dark:text-[#60A5FA]'
                    : 'font-medium text-gray-500 dark:text-white/55'
                }`}>
                  {formatDayLabel(day.date, i)}
                </span>
                <span className="text-base leading-none">{emoji}</span>
                <span className="flex-1 text-xs text-gray-500 dark:text-white/55 truncate">
                  {dayLabel}
                </span>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className={`text-xs font-semibold ${
                    isToday ? 'text-gray-900 dark:text-white/90' : 'text-gray-700 dark:text-white/70'
                  }`}>
                    {day.max}°
                  </span>
                  <span className="text-xs text-gray-500 dark:text-white/55">/ {day.min}°</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
