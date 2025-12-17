import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { MongooseModule } from '@nestjs/mongoose';
import { CronService } from './cron.service';
import { CronController } from './cron.controller';
import { UserOnboarding, UserOnboardingSchema } from '../user/user-onboarding.schema';
import { UserPosts, UserPostsSchema } from '../content-plan/user-posts.schema';
import { Strategy, StrategySchema } from '../content-plan/strategy.schema';
import { NicheData, NicheDataSchema } from '../content-plan/niche-data.schema';
import { User, UserSchema } from '../user/user.schema';
import { ContentPlanModule } from '../content-plan/content-plan.module';
import { StrategyModule } from '../strategy/strategy.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserOnboarding.name, schema: UserOnboardingSchema },
      { name: UserPosts.name, schema: UserPostsSchema },
      { name: Strategy.name, schema: StrategySchema },
      { name: NicheData.name, schema: NicheDataSchema },
    ]),
    ContentPlanModule,
    StrategyModule,
  ],
  controllers: [CronController],
  providers: [CronService],
  exports: [CronService],
})
export class CronModule {}
