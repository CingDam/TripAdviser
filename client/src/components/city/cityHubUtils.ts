// ── 헬퍼 ───────────────────────────────────────────────────────────────────

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function getWeatherInfo(code: number, isDay = true): { label: string; emoji: string; animation: string } {
  if (code === 0) return {
    label: '맑음', emoji: isDay ? '☀️' : '🌙',
    animation: isDay ? '/weather-animation/sunny.json' : '/weather-animation/night.json',
  };
  if (code === 1) return {
    label: '대체로 맑음', emoji: isDay ? '🌤️' : '🌙',
    animation: isDay ? '/weather-animation/sunny.json' : '/weather-animation/night.json',
  };
  if (code === 2) return {
    label: '구름 조금', emoji: '⛅',
    animation: isDay ? '/weather-animation/partly_cloudy.json' : '/weather-animation/cloudy(night).json',
  };
  if (code === 3) return {
    label: '흐림', emoji: '☁️',
    animation: isDay ? '/weather-animation/windy.json' : '/weather-animation/cloudy(night).json',
  };
  if (code <= 48) return { label: '안개', emoji: '🌫️', animation: '/weather-animation/Foggy.json' };
  if (code <= 55) return { label: '이슬비', emoji: '🌦️', animation: '/weather-animation/mist.json' };
  if (code <= 65) return {
    label: '비', emoji: '🌧️',
    animation: isDay ? '/weather-animation/storm&showers(day).json' : '/weather-animation/rainy(night).json',
  };
  if (code <= 77) return {
    label: '눈', emoji: '❄️',
    animation: isDay ? '/weather-animation/snow.json' : '/weather-animation/snow(night).json',
  };
  if (code <= 82) return {
    label: '소나기', emoji: '🌦️',
    animation: isDay ? '/weather-animation/partly_shower.json' : '/weather-animation/rainy(night).json',
  };
  if (code <= 86) return {
    label: '눈 소나기', emoji: '🌨️',
    animation: isDay ? '/weather-animation/snow.json' : '/weather-animation/snow(night).json',
  };
  return { label: '뇌우', emoji: '⛈️', animation: '/weather-animation/storm.json' };
}

export function formatDayLabel(dateStr: string, index: number): string {
  if (index === 0) return '오늘';
  if (index === 1) return '내일';
  return DAYS[new Date(dateStr).getDay()] + '요일';
}

export function formatRelativeDate(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  if (diff < MIN) return '방금 전';
  if (diff < HOUR) return `${Math.floor(diff / MIN)}분 전`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}시간 전`;
  if (diff < DAY * 7) return `${Math.floor(diff / DAY)}일 전`;
  const d = new Date(isoString);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}
