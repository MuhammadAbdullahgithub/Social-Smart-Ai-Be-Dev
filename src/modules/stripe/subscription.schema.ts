import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum SUBSCRIPTION_STATUS {
  ACTIVE = 'active',
  CANCELED = 'canceled',
  INCOMPLETE = 'incomplete',
  INCOMPLETE_EXPIRED = 'incomplete_expired',
  PAST_DUE = 'past_due',
  TRIALING = 'trialing',
  UNPAID = 'unpaid',
}

export enum SUBSCRIPTION_PLAN {
  CREATOR = 'creator',
  BUSINESS = 'business',
}

@Schema({ timestamps: true })
export class Subscription {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true })
  stripeSubscriptionId: string;

  @Prop({ type: String, required: true })
  stripeCustomerId: string;

  @Prop({ type: String, required: true })
  stripePriceId: string;

  @Prop({ type: String, enum: Object.values(SUBSCRIPTION_PLAN), required: true })
  plan: SUBSCRIPTION_PLAN;

  @Prop({ type: String, enum: Object.values(SUBSCRIPTION_STATUS), required: true })
  status: SUBSCRIPTION_STATUS;

  @Prop({ type: Date })
  currentPeriodStart: Date;

  @Prop({ type: Date })
  currentPeriodEnd: Date;

  @Prop({ type: Date })
  canceledAt?: Date;

  @Prop({ type: Date })
  endedAt?: Date;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: String })
  cancelReason?: string;

  @Prop({ type: Boolean, default: true })
  isSubscriptionActive: boolean;
}

export const SubscriptionSchema = SchemaFactory.createForClass(Subscription);

export type SubscriptionDocument = Subscription & Document;
