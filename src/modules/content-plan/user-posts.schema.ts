import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type UserPostsDocument = UserPosts & Document;

export class PostItem {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  day: string;

  @Prop({ required: true })
  date: string; // YYYY-MM-DD format

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  contentType: string; // 'Post' or 'Reel'

  @Prop({ required: true })
  hook: string;

  @Prop({ required: true })
  caption: string;

  @Prop({ type: [String], required: true })
  hashtags: string[];

  @Prop({ required: true })
  contentPillar: string;

  @Prop({ default: false })
  isCompleted: boolean;

  @Prop({ default: 0 })
  engagementScore: number;

  @Prop()
  thumbnailUrl?: string;

  @Prop()
  videoUrl?: string;

  @Prop({ default: Date.now })
  createdAt: Date;

  @Prop({ default: Date.now })
  updatedAt: Date;
}

@Schema({ timestamps: true })
export class UserPosts {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  platform: string; // 'TikTok' or 'Instagram'

  @Prop({ type: [PostItem], default: [] })
  posts: PostItem[];

  @Prop({ type: [PostItem], default: [] })
  reels: PostItem[];

  @Prop({ required: true })
  weekId: string; // YYYY-MM-DD format

  @Prop({ required: true })
  niche: string;

  @Prop({ default: 0 })
  completionPercentage: number;

  @Prop({ default: 0 })
  postsPublished: number;

  @Prop({ default: 0 })
  totalPosts: number;
}

export const UserPostsSchema = SchemaFactory.createForClass(UserPosts);
