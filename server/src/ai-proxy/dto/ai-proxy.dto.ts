import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// 항공편 시각 "HH:mm" (24시간) — 첫날/마지막날 가용시간 판단용
const TIME_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
// 여행 속도 — ai-server GenerateRequest.pace와 같은 값
const TRAVEL_PACES = ['relaxed', 'normal', 'packed'] as const;

// ai-server core/models.py의 Pydantic 모델과 동일한 구조 — 클라이언트 입력 검증용

// places는 하위호환을 위해 string 또는 { name, lat?, lng? } 객체 모두 허용
// 좌표를 함께 보내면 ai-server의 get_directions tool이 Haversine 거리 추정 가능
export class ChatDayPlan {
  @IsString()
  @MaxLength(10)
  date: string;

  @IsArray()
  places: (string | { name: string; lat?: number; lng?: number })[];

  // 첫날 현지 도착 시각 — 오후 반나절 판단용
  @IsOptional()
  @IsString()
  @Matches(TIME_HHMM)
  arrival_time?: string;

  // 마지막날 출국 시각 — 귀국일/오전 반나절 판단용
  @IsOptional()
  @IsString()
  @Matches(TIME_HHMM)
  departure_time?: string;
}

export class ChatHistoryContext {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  city?: string;
}

export class ChatHistory {
  @IsString()
  @MaxLength(10)
  role: string;

  @IsString()
  @MaxLength(1000)
  text: string;

  @IsOptional()
  context?: ChatHistoryContext;
}

export class NearbyPlace {
  @IsString()
  name: string;

  @IsString()
  formatted_address: string;

  @IsNumber()
  @IsOptional()
  rating?: number;

  @IsNumber()
  @IsOptional()
  user_ratings_total?: number;

  @IsNumber()
  @IsOptional()
  price_level?: number;
}

export class ChatRequest {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  message: string;

  @IsString()
  @MaxLength(100)
  city: string;

  @IsArray()
  @IsOptional()
  day_plans?: ChatDayPlan[];

  @IsArray()
  @IsOptional()
  history?: ChatHistory[];

  // 실시간 근처 장소 — 클라이언트가 맛집/카페 등 키워드 감지 시 nearby API 결과를 함께 전송
  @IsArray()
  @IsOptional()
  nearby_places?: NearbyPlace[];

  // nearby 검색에 사용된 카테고리 — AI가 어떤 요청인지 파악하는 데 사용
  @IsString()
  @IsOptional()
  @MaxLength(20)
  nearby_category?: string;

  // Agent의 search_places·get_weather tool 컨텍스트 — 현재 일정 중심 좌표
  @IsNumber()
  @IsOptional()
  @Min(-90)
  @Max(90)
  center_lat?: number;

  @IsNumber()
  @IsOptional()
  @Min(-180)
  @Max(180)
  center_lng?: number;

  // 일정 설정의 여행 스타일 — 질문과 따로 보낸다(ai-server가 배경 정보로만 쓴다). 누락 시 whitelist가 잘라낸다
  @IsString()
  @IsOptional()
  @MaxLength(500)
  travel_style?: string;
}

export class GenerateRequest {
  @IsString()
  @MaxLength(100)
  city: string;

  @IsArray()
  dates: string[];

  // 날짜별 방문 도시 매핑 — {"2025-06-01": "오사카", "2025-06-02": "교토"}
  @IsOptional()
  day_cities?: Record<string, string>;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  style?: string;

  // 숙소명 — 도시 이동일 출발 역/터미널 추론용. DTO 누락 시 whitelist가 잘라내 ai-server에 전달 안 됨
  @IsString()
  @IsOptional()
  @MaxLength(200)
  hotel_name?: string;

  // 사용자가 꼭 가고 싶다고 언급한 장소·랜드마크·세부지역 — 자동생성 일정에 강제 포함
  @IsArray()
  @IsOptional()
  must_visit?: string[];

  // 첫날 현지 도착 시각 "HH:mm" — 오후 반나절 장소 수 차등용
  @IsOptional()
  @IsString()
  @Matches(TIME_HHMM)
  arrival_time?: string;

  // 마지막날 출국 시각 "HH:mm" — 귀국일/오전 반나절 장소 수 차등용
  @IsOptional()
  @IsString()
  @Matches(TIME_HHMM)
  departure_time?: string;

  // 1인 전체 예산(KRW) — 있으면 ai-server가 그 안에 맞춰 일정 구성. DTO 누락 시 whitelist가 잘라냄
  // 최소 1원 — 0원은 의미 없는 예산이라 '미설정'과 구분하지 않고 거부 (ai-server gt=0와 일치)
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100_000_000)
  budget_krw?: number;

  // 여행 속도 — ai-server가 하루 가용 시간을 정해 장소 수를 고른다. DTO 누락 시 whitelist가 잘라내 항상 '보통'이 된다
  @IsOptional()
  @IsIn(TRAVEL_PACES)
  pace?: (typeof TRAVEL_PACES)[number];
}

export class SortPlace {
  @IsString()
  place_id: string;

  @IsString()
  name: string;

  @IsString()
  formatted_address: string;

  location: { lat: number; lng: number };
  types: string[];

  @IsNumber()
  @IsOptional()
  rating?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  user_ratings_total?: number;

  @IsNumber()
  @IsOptional()
  priceLevel?: number;

  @IsString()
  @IsOptional()
  photoUrl?: string;

  @IsString()
  @IsOptional()
  timeSlot?: string;
}

export class SortRequest {
  @IsArray()
  places: SortPlace[];

  @IsString()
  @MaxLength(10)
  date: string;

  // 현지 차량 이용 여부 — false면 ai-server 이동수단 추정에서 '차량' 제외. DTO 누락 시 whitelist가 잘라냄
  @IsOptional()
  @IsBoolean()
  use_car?: boolean;
}

export class TransitCandidate {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(300)
  formatted_address?: string;
}

export class SelectTransitRequest {
  @IsString()
  @MaxLength(200)
  from_place: string;

  @IsString()
  @MaxLength(200)
  to_place: string;

  @IsArray()
  candidates: TransitCandidate[];
}
