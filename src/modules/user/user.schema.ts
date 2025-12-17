import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { USER_ROLE, NICHE, GOAL, PLATFORM, POSTING_FREQUENCY } from 'src/constants/common.constant';

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true, type: String })
  firstName: string;

  @Prop({ required: true, trim: true, type: String })
  lastName: string;

  @Prop({
    trim: true,
    unique: true,
    type: String,
    required: true,
    lowercase: true,
  })
  email: string;

  @Prop({ required: true, type: String })
  password: string;
  
  @Prop({ default: false, type: Boolean })
  emailVerified: boolean;

  @Prop({ default: false, type: Boolean })
  isSubscribed: boolean;

  @Prop({ default: false, type: Boolean })
  isOnboardingComplete: boolean;

  @Prop({ type: String })
  stripeCustomerId?: string;

  @Prop({ type: String, enum: Object.values(USER_ROLE), required: false })
  userRole?: string;

  @Prop({ default: "", type: String })
  userImage: string;
}

export const UserSchema = SchemaFactory.createForClass(User);

export type UserDocument = User & Document;

UserSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  return user;
};
