import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ContentPlanController } from './content-plan.controller';
import { ContentPlanService } from './content-plan.service';
import { ContentPost, ContentPostSchema } from './content-post.schema';
import { Strategy, StrategySchema } from './strategy.schema';
import { UserPosts, UserPostsSchema } from './user-posts.schema';
import { NicheData, NicheDataSchema } from './niche-data.schema';
import { UserOnboarding, UserOnboardingSchema } from '../user/user-onboarding.schema';
import { User, UserSchema } from '../user/user.schema';
import { DataScrapingModule } from '../data-scraping/data-scraping.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ContentPost.name, schema: ContentPostSchema },
      { name: Strategy.name, schema: StrategySchema },
      { name: UserPosts.name, schema: UserPostsSchema },
      { name: NicheData.name, schema: NicheDataSchema },
      { name: UserOnboarding.name, schema: UserOnboardingSchema },
      { name: User.name, schema: UserSchema }
    ]),
    DataScrapingModule
  ],
  controllers: [ContentPlanController],
  providers: [ContentPlanService],
  exports: [ContentPlanService],
})
export class ContentPlanModule {}
