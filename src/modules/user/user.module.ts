import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { OnboardingController } from './onboarding.controller';
import { PasswordController } from './password.controller';
import { User, UserSchema } from './user.schema';
import { UserOnboarding, UserOnboardingSchema } from './user-onboarding.schema';
import { Subscription, SubscriptionSchema } from '../stripe/subscription.schema';
import { MediaService } from '../media/media.service';
import { SESMailService } from '../email/ses-email.service';
import { OtpService } from '../auth/otp.service';
import { Otp, OtpSchema } from '../auth/otp.schema';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserOnboarding.name, schema: UserOnboardingSchema },
      { name: Subscription.name, schema: SubscriptionSchema },
      { name: Otp.name, schema: OtpSchema }
    ]),
    EmailModule,
  ],
  controllers: [UserController, OnboardingController, PasswordController],
  providers: [UserService, MediaService, SESMailService, OtpService],
  exports: [UserService],
})
export class UserModule {}
