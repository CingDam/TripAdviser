import { ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ReviewService } from './review.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { CreateReportDto } from '../community/dto/create-report.dto';

interface AuthRequest {
  user: { userNum: number };
}

@ApiTags('리뷰')
@Controller('review')
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  // GET /api/review/stats?placeId=xxx — 장소별 평균 평점·리뷰 수 (인증 불필요)
  @Get('stats')
  getStats(@Query('placeId') placeId: string) {
    return this.reviewService.getStats(placeId);
  }

  // GET /api/review/bulk-stats?ids=pid1,pid2,... — 검색 카드 일괄 평점 조회
  @Get('bulk-stats')
  getBulkStats(@Query('ids') ids: string) {
    const placeIds = ids ? ids.split(',').filter(Boolean) : [];
    return this.reviewService.getBulkStats(placeIds);
  }

  // GET /api/review?placeId=xxx — 장소별 리뷰 목록 (로그인 시 좋아요 여부 포함)
  // JWT 가드 없이 req.user가 undefined일 수 있어 옵셔널 체이닝으로 꺼냄
  @Get()
  findByPlace(
    @Query('placeId') placeId?: string,
    @Req() req: Record<string, unknown> = {},
  ) {
    const userNum = (req.user as { userNum?: number } | undefined)?.userNum;
    if (placeId) return this.reviewService.findByPlace(placeId, userNum);
    return this.reviewService.findAll();
  }

  // POST /api/review — 리뷰 작성
  @Post()
  @UseGuards(AuthGuard('jwt'))
  create(@Req() req: AuthRequest, @Body() dto: CreateReviewDto) {
    return this.reviewService.create(req.user.userNum, dto);
  }

  // DELETE /api/review/:id — 리뷰 삭제 (본인만)
  @Delete(':id')
  @UseGuards(AuthGuard('jwt'))
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest) {
    return this.reviewService.remove(id, req.user.userNum);
  }

  // POST /api/review/:id/like — 좋아요 토글
  @Post(':id/like')
  @UseGuards(AuthGuard('jwt'))
  toggleLike(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest) {
    return this.reviewService.toggleLike(id, req.user.userNum);
  }

  // POST /api/review/:id/report — 리뷰 신고 (중복 신고 409)
  @Post(':id/report')
  @UseGuards(AuthGuard('jwt'))
  reportReview(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthRequest,
    @Body() dto: CreateReportDto,
  ) {
    return this.reviewService.reportReview(
      id,
      req.user.userNum,
      dto.reason ?? null,
    );
  }
}
