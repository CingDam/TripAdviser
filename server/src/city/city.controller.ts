import { ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CityService } from './city.service';
import { CreateCityDto } from './dto/create-city.dto';
import { RolesGuard } from '../admin/guards/roles.guard';
import { Roles } from '../admin/decorators/roles.decorator';
import { Role } from '../admin/roles.enum';

@ApiTags('도시')
@Controller('city')
export class CityController {
  constructor(private readonly cityService: CityService) {}

  // GET /api/city — 도시 목록 (plan_count 내림차순)
  @Get()
  findAll() {
    return this.cityService.findAll();
  }

  // GET /api/city/:id — 도시 단건 조회
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.cityService.findOne(id);
  }

  // POST /api/city — 도시 추가 (관리자 전용) + Pexels 대표 이미지 자동 저장
  // 일반 사용자의 도시 등록은 일정 저장 시 '직접 입력' 경로(PlanService.resolveCity)로만 — 그쪽은 좌표를 geocode한다
  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.Admin)
  create(@Body() dto: CreateCityDto) {
    return this.cityService.create(dto);
  }

  // PATCH /api/city/images — 전체 도시 대표 사진 다시 받기 (관리자 전용)
  @Patch('images')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.Admin)
  refreshAllImages() {
    return this.cityService.refreshAllImages();
  }

  // PATCH /api/city/:id/image — 한 도시 대표 사진 다시 받기 (관리자 전용)
  @Patch(':id/image')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.Admin)
  refreshImage(@Param('id', ParseIntPipe) id: number) {
    return this.cityService.refreshImage(id);
  }
}
