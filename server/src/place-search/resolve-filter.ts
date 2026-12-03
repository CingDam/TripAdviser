// AI 자동생성이 낸 장소 이름을 resolve할 때, 방문할 곳이 아닌 후보를 거른다.
// 실제 사례: '시즈오카시'(도시 자체), '(株)静岡朝日テレビ'(방송사 사무실), 점심 자리에 들어간 호텔

// 나라·광역 단위 — 이름이 무엇이든 방문지가 아니다
const REGION_TYPES = ['administrative_area_level_1', 'country', 'postal_code'];

// 시·군 단위 — 여행 도시 자체('시즈오카시')면 지도 핀이 도시 중심에 꽂히므로 거른다.
// 다른 마을(시라카와고·가와고에)은 그 자체가 목적지일 수 있어 도시 이름과 같을 때만 거른다.
// 동네(neighborhood·sublocality)는 아예 보지 않는다 — 하라주쿠·도톤보리처럼 돌아다니는 곳이 목적지인 경우가 많다
const TOWN_TYPES = [
  'locality',
  'administrative_area_level_2',
  'administrative_area_level_3',
  'colloquial_area',
];

// 도시 이름 비교용 — 공백과 끝의 행정 단위 접미사(시·市·city 등)를 떼고 비교한다
const normalizeCityName = (v: string): string =>
  v
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(특별시|광역시|시|군|市|町|村|県|-shi|city)$/, '');

// 사무실·업무 시설 — 관광객이 들르는 곳이 아니다
const OFFICE_TYPES = [
  'corporate_office',
  'real_estate_agency',
  'insurance_agency',
  'accounting',
  'lawyer',
  'finance',
  'bank',
  'atm',
  'storage',
  'moving_company',
];

// 숙소 — 숙소는 사용자가 교통·숙소 설정에서 정하는 칸이다. 생성 결과에 섞이면 '점심' 같은 시간대가 붙는다
const LODGING_TYPES = [
  'lodging',
  'hotel',
  'resort_hotel',
  'japanese_inn',
  'hostel',
  'motel',
  'bed_and_breakfast',
  'guest_house',
  'inn',
  'extended_stay_hotel',
];

// 회사 표기 — Google이 업종 타입을 안 붙이는 회사(point_of_interest만)를 이름으로 거른다
const COMPANY_NAME =
  /[(（]\s*(株|有)\s*[)）]|㈱|㈲|株式会社|有限会社|合同会社|주식회사|\(주\)/;

// 관광 명소로 함께 분류되면 남긴다 — 도청 전망대·유명 료칸처럼 그 자체가 볼거리인 곳
const ATTRACTION_TYPES = [
  'tourist_attraction',
  'historical_landmark',
  'museum',
];

// 숙소 거르기는 생성 경로의 카테고리일 때만 — 챗봇에 "이 호텔 넣어줘"처럼 숙소를 직접 고른 경우는 남긴다
const GENERATED_CATEGORIES = [
  '관광지',
  '식당',
  '카페',
  '쇼핑',
  '자연',
  '문화',
  '액티비티',
];

export interface ResolveCandidate {
  name: string;
  types: string[];
}

// 일정에 넣을 만한 후보인가 — 명소로도 분류되면 다른 타입과 관계없이 통과
// city — 일정의 여행 도시(resolve 요청의 city). 도시 자체가 장소로 들어오는 것을 거르는 데 쓴다
export function isVisitableCandidate(
  candidate: ResolveCandidate,
  category?: string,
  city?: string,
): boolean {
  const { name, types } = candidate;
  if (types.some((t) => ATTRACTION_TYPES.includes(t))) return true;
  if (types.some((t) => REGION_TYPES.includes(t))) return false;
  const isTown = types.some((t) => TOWN_TYPES.includes(t));
  if (isTown && city && normalizeCityName(name) === normalizeCityName(city))
    return false;
  if (types.some((t) => OFFICE_TYPES.includes(t))) return false;
  if (COMPANY_NAME.test(name)) return false;
  const generated =
    category !== undefined && GENERATED_CATEGORIES.includes(category);
  if (generated && types.some((t) => LODGING_TYPES.includes(t))) return false;
  return true;
}
