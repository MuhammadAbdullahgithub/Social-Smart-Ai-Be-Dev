import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DataScrapingController } from './data-scraping.controller';
import { DataScrapingService } from './data-scraping.service';
import { ApifyService } from './apify.service';
import { DataProcessingService } from './data-processing.service';
import { InstagramService } from './instagram.service';
import { User, UserSchema } from '../user/user.schema';
import { UserOnboarding, UserOnboardingSchema } from '../user/user-onboarding.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserOnboarding.name, schema: UserOnboardingSchema }
    ])
  ],
  controllers: [DataScrapingController],
  providers: [DataScrapingService, ApifyService, DataProcessingService, InstagramService],
  exports: [DataScrapingService, ApifyService, DataProcessingService, InstagramService],
})
export class DataScrapingModule {}
