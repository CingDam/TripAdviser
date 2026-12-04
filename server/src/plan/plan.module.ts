import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Plan } from './entities/plan.entity';
import { DayPlan } from './entities/day-plan.entity';
import { City } from '../city/entities/city.entity';
import { PlanController } from './plan.controller';
import { PlanService } from './plan.service';
import { CityModule } from '../city/city.module';
import { PlaceSearchModule } from '../place-search/place-search.module';
import { AiConversationModule } from '../ai-conversation/ai-conversation.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Plan, DayPlan, City]),
    CityModule,
    PlaceSearchModule,
    AiConversationModule,
  ],
  controllers: [PlanController],
  providers: [PlanService],
})
export class PlanModule {}
