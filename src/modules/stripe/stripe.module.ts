import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { StripeController } from './stripe.controller';
import { PlansController } from './plans.controller';
import { StripeService } from './stripe.service';
import { Subscription, SubscriptionSchema } from './subscription.schema';
import { User, UserSchema } from '../user/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Subscription.name, schema: SubscriptionSchema },
      { name: User.name, schema: UserSchema },
    ]),
    ConfigModule,
  ],
  controllers: [StripeController, PlansController],
  providers: [StripeService],
  exports: [StripeService],
})
export class StripeModule {}
