import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StrategyController } from './strategy.controller';
import { StrategyService } from './strategy.service';
import { UserOnboarding, UserOnboardingSchema } from '../user/user-onboarding.schema';
import { User, UserSchema } from '../user/user.schema';
import { Strategy, StrategySchema } from '../content-plan/strategy.schema';
import { NicheData, NicheDataSchema } from '../content-plan/niche-data.schema';
import { DataScrapingModule } from '../data-scraping/data-scraping.module';
import { ContentPlanModule } from '../content-plan/content-plan.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserOnboarding.name, schema: UserOnboardingSchema },
      { name: User.name, schema: UserSchema },
      { name: Strategy.name, schema: StrategySchema },
      { name: NicheData.name, schema: NicheDataSchema }
    ]),
    DataScrapingModule,
    ContentPlanModule
  ],
  controllers: [StrategyController],
  providers: [StrategyService],
  exports: [StrategyService],
})
export class StrategyModule {}
