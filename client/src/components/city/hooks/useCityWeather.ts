'use client';
import { useState } from 'react';
import type { OpenMeteoResponse, WeatherData } from '../cityHubTypes';

// 날씨 — 도시 정보와 따로 불러온다. 날씨만 실패해도 도시 화면은 그대로 쓰고, 날씨 칸에서 다시 시도한다
export function useCityWeather() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherFailed, setWeatherFailed] = useState(false);
  const loadWeather = async (lat: number, lng: number) => {
    setWeatherFailed(false);
    try {
      // Open-Meteo — API 키 불필요, 완전 무료
      // current_weather: 현재 기온·풍속·낮밤 / daily: 7일 예보
      const wRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto&forecast_days=7`,
      );
      if (!wRes.ok) throw new Error(`날씨 응답 ${wRes.status}`);
      const wData = (await wRes.json()) as OpenMeteoResponse;
      setWeather({
        current: {
          temperature: Math.round(wData.current_weather.temperature),
          windspeed: Math.round(wData.current_weather.windspeed),
          weatherCode: wData.current_weather.weathercode,
          isDay: wData.current_weather.is_day === 1,
        },
        daily: wData.daily.time.map((date, i) => ({
          date,
          max: Math.round(wData.daily.temperature_2m_max[i]),
          min: Math.round(wData.daily.temperature_2m_min[i]),
          weatherCode: wData.daily.weathercode[i],
        })),
      });
    } catch {
      setWeatherFailed(true);
    }
  };

  return { weather, weatherFailed, loadWeather };
}
