import { Module } from '@nestjs/common';
import { PlaceSearchController } from './place-search.controller';
import { PlaceSearchService } from './place-search.service';

@Module({
  controllers: [PlaceSearchController],
  providers: [PlaceSearchService],
  // PlanService가 직접 입력 도시 좌표를 geocode할 때 사용
  exports: [PlaceSearchService],
})
export class PlaceSearchModule {}
