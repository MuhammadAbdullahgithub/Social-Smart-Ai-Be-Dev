import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type NicheDataDocument = NicheData & Document;

@Schema({ timestamps: true })
export class NicheData {
  @Prop({ required: true, unique: true })
  niche: string;

  @Prop({ type: Object, required: true })
  tiktokData: {
    processedData: any[];
    strategyData: {
      topHashtags: Array<{
        name: string;
        count: number;
        avgEngagement: number;
      }>;
      topCreators: Array<{
        name: string;
        nickName: string;
        verified: boolean;
        fans: number;
        avgEngagement: number;
        postCount: number;
      }>;
      contentThemes: Array<{
        theme: string;
        count: number;
        avgEngagement: number;
      }>;
      optimalPostingTimes: Array<{
        hour: number;
        avgEngagement: number;
      }>;
      viralContentPatterns: Array<{
        pattern: string;
        description: string;
        avgEngagement: number;
      }>;
      nicheInsights: {
        avgDuration: number;
        commonAspectRatios: Array<{
          ratio: string;
          count: number;
        }>;
        topMusicGenres: Array<{
          genre: string;
          count: number;
        }>;
      };
    };
    summary: {
      totalPosts: number;
      avgEngagement: number;
      topPerformingHashtags: string[];
      niche: string;
    };
    topHashtags: string[];
  };

  @Prop({ type: Object, required: true })
  instagramData: {
    instagramData: {
      topHashtags: Array<{
        name: string;
        postsCount: number;
        postsPerDay: string;
        relatedHashtags: Array<{
          hash: string;
          info: string;
        }>;
      }>;
      totalPosts: number;
      avgPostsPerDay: number;
    };
    summary: {
      niche: string;
      totalHashtags: number;
      topPerformingHashtag: string;
    };
  };

  @Prop({ default: Date.now })
  lastUpdated: Date;

  @Prop({ default: false })
  isActive: boolean;
}

export const NicheDataSchema = SchemaFactory.createForClass(NicheData);
