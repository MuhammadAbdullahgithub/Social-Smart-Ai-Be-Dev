import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { USER_ROLE, NICHE, GOAL, PLATFORM, POSTING_FREQUENCY, BRAND_VOICE } from 'src/constants/common.constant';

@Schema({ timestamps: true })
export class UserOnboarding {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  userId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(USER_ROLE) })
  userRole?: string;

  @Prop({ type: String, maxlength: 120 })
  niche?: string;


  @Prop({ type: [String], enum: Object.values(GOAL) })
  goals?: string[];

  @Prop({ type: [String], enum: Object.values(PLATFORM) })
  platforms?: string[];

  @Prop({ type: String, enum: Object.values(POSTING_FREQUENCY) })
  postingFrequency?: string;

  @Prop({ type: String })
  instagramUrl?: string;

  @Prop({ type: String })
  tiktokUrl?: string;

  @Prop({ type: String })
  websiteUrl?: string;

  @Prop({ type: String })
  locationLink?: string;

  @Prop({ type: String, enum: Object.values(BRAND_VOICE), required: false })
  brandVoice?: string;
}

export const UserOnboardingSchema = SchemaFactory.createForClass(UserOnboarding);

export type UserOnboardingDocument = UserOnboarding & Document;
