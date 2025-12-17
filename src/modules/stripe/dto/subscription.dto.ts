import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { SUBSCRIPTION_PLAN } from '../subscription.schema';

export class CreatePaymentDto {
  @ApiProperty({ enum: SUBSCRIPTION_PLAN, description: 'Subscription plan to purchase' })
  @IsEnum(SUBSCRIPTION_PLAN)
  @IsNotEmpty()
  plan: SUBSCRIPTION_PLAN;
}

export class CancelSubscriptionDto {
  @ApiProperty({ required: false, description: 'Reason for cancellation' })
  reason?: string;

  
}
