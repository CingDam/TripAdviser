// 날짜별 도시 배정 — 여러 도시를 도는 여행에서 각 날짜를 어느 도시에서 보낼지

// 챗봇이 이동·귀국만 하는 날에 붙이는 날짜별 도시 값 — 장소를 채우지 않는 날이라 도시로 보지 않는다
export const DAY_CITY_SKIP = '_skip';

// 챗봇이 정한 날짜별 도시 값에서 도시 이름만 — '오사카 (오사카 성)'·'교토→오사카'처럼 장소·이동이 붙어 올 수 있다
export function bareCityName(value: string): string {
  return value.split('→')[0].split('(')[0].trim();
}

// 기본 배정: 고른 순서대로 날짜를 연속 구간으로 나눈다(앞 도시가 남는 날을 하나씩 더 가진다).
// 예) 3일 · [오사카, 교토] → 오사카·오사카·교토 / 5일 · [A, B, C] → A·A·B·B·C
export function defaultDayCity(index: number, dayCount: number, cityNames: string[]): string {
  return cityNames[Math.floor((index * cityNames.length) / dayCount)];
}

// 실제 배정: 사용자가 고른 값이 지금 도시 목록에 있으면 그것, 없으면(도시를 뺐거나 날짜가 새로 생김) 기본 배정
export function resolveDayCities(
  dates: string[],
  cityNames: string[],
  chosen: Record<string, string>,
): Record<string, string> {
  if (cityNames.length === 0) return {};
  return Object.fromEntries(
    dates.map((date, i) => [
      date,
      cityNames.includes(chosen[date]) ? chosen[date] : defaultDayCity(i, dates.length, cityNames),
    ]),
  );
}
