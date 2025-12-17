import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ContentPostDocument = ContentPost & Document;

@Schema({ timestamps: true })
export class ContentPost {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, required: true })
  platform: string;

  @Prop({ type: String, required: true })
  day: string;

  @Prop({ type: String, required: true })
  title: string;

  @Prop({ type: String, required: true })
  contentType: string;

  @Prop({ type: String, required: true })
  hook: string;

  @Prop({ type: String, required: true })
  caption: string;

  @Prop({ type: [String], default: [] })
  hashtags: string[];

  @Prop({ type: Boolean, default: false })
  isCompleted: boolean;

  @Prop({ type: Date, required: true })
  scheduledDate: Date;

  @Prop({ type: String })
  weekId: string;

  @Prop({ type: String })
  niche: string;

  @Prop({ type: String })
  contentPillar: string;

  @Prop({ type: Number, default: 0 })
  engagementScore: number;

  @Prop({ type: String })
  thumbnailUrl: string;

  @Prop({ type: String })
  videoUrl: string;
}

export const ContentPostSchema = SchemaFactory.createForClass(ContentPost);
