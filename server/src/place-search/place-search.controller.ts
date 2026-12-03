import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ArrayMaxSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PlaceSearchService } from './place-search.service';
import { OpeningHoursService } from './opening-hours.service';

// 한 번에 받는 장소 수 — 하루 최대 장소(50)를 넘지 않는 선에서, 일정 화면이 보이는 장소를 한 번에 묻는다
const MAX_HOURS_PLACES = 30;

class OpeningHoursDto {
  @IsArray()
  @ArrayMaxSize(MAX_HOURS_PLACES)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  // URL 경로에 그대로 들어가므로 place_id 문자·길이만 허용 — 경로 조작 차단, 짧은 임의 id로 캐시 키를 쌓는 남용 축소.
  // 길이는 ai-server Place 모델의 place_id 검증(10~100자)과 같다
  @Matches(/^[A-Za-z0-9_-]{10,100}$/, { each: true })
  placeIds: string[];
}

class ResolvePlaceDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsString()
  @MaxLength(100)
  city: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  category?: string;
}

class NearbySearchDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  lng: number;

  @IsString()
  @MaxLength(20)
  category: string;

  @IsOptional()
  @IsNumber()
  @Min(200)
  @Max(5000)
  radius?: number;
}

class NearbyTransitDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  lng: number;

  @IsOptional()
  @IsNumber()
  @Min(200)
  @Max(3000)
  radius?: number;
}

class WalkDistanceDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  fromLat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  fromLng: number;

  @IsNumber()
  @Min(-90)
  @Max(90)
  toLat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  toLng: number;
}

@ApiTags('장소 검색')
@Controller('place-search')
export class PlaceSearchController {
  constructor(
    private readonly placeSearchService: PlaceSearchService,
    private readonly openingHoursService: OpeningHoursService,
  ) {}

  // 영업시간 — 일정 화면 충돌 경고와 ai-server 정렬 검사가 함께 쓴다. 비로그인 일정 편집도 쓰므로 공개하되,
  // Place Details 상위 요금(Enterprise)이라 전역 60회/분보다 낮게 묶는다 (같은 장소는 7일 캐시)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('opening-hours')
  openingHours(@Body() dto: OpeningHoursDto) {
    return this.openingHoursService.openingHours(dto.placeIds);
  }

  // 비로그인도 공항·호텔 검색 가능 — TripSetupModal에서 인증 없이 호출
  @Get()
  search(@Query('query') query: string, @Query('type') type: string) {
    return this.placeSearchService.search(query, type);
  }

  // AI 자동생성 장소명을 실제 Google place_id·좌표로 변환 — 비로그인도 챗봇·자동생성에서 호출 가능
  @Post('resolve')
  resolvePlace(@Body() dto: ResolvePlaceDto) {
    return this.placeSearchService.resolvePlace(
      dto.name,
      dto.city,
      dto.category,
    );
  }

  // 현재 일정 중심 좌표 반경 내 실제 장소 조회 — 챗봇 근처 추천에 실시간 데이터 주입용
  @Post('nearby')
  searchNearby(@Body() dto: NearbySearchDto) {
    return this.placeSearchService.searchNearby(
      dto.lat,
      dto.lng,
      dto.category,
      dto.radius,
    );
  }

  // 두 장소 사이 중간 좌표 근처 교통 거점(역·터미널) 후보 조회 — 자동생성 중간 역 삽입용
  @Post('nearby-transit')
  searchNearbyTransit(@Body() dto: NearbyTransitDto) {
    return this.placeSearchService.searchNearbyTransit(
      dto.lat,
      dto.lng,
      dto.radius,
    );
  }

  // 두 좌표 사이 실제 도보 이동 시간 조회 — 역 삽입 여부가 직선거리로 애매한 회색지대 판단용
  @Post('walk-distance')
  async walkDistance(@Body() dto: WalkDistanceDto) {
    const minutes = await this.placeSearchService.walkMinutes(
      { lat: dto.fromLat, lng: dto.fromLng },
      { lat: dto.toLat, lng: dto.toLng },
    );
    return { minutes };
  }
}
