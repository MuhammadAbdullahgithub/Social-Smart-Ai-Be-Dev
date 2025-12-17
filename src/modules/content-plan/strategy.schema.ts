import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type StrategyDocument = Strategy & Document;

@Schema({ timestamps: true })
export class Strategy {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  userId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  strategyBreakdown: {
    nicheOpportunity: { description: string };
    goals: { description: string };
    idealAudience: { description: string };
    strategicEdge: { description: string };
    why: { description: string };
    how: { description: string };
    who: { description: string };
    where: { description: string };
  };

  @Prop({ type: Object, required: true })
  contentPillars: {
    pillars: Array<{
      name: string;
      description: string;
      icon: string;
    }>;
    btsPersonal: { description: string };
    valueTips: { description: string };
    trendyRelatable: { description: string };
    community: { description: string };
  };

  @Prop({ type: Object, required: true })
  contentMix: {
    mix: Array<{
      name: string;
      description: string;
      percentage: number;
    }>;
  };

  @Prop({ type: Object, required: true })
  optimizationTips: {
    tips: Array<{
      name: string;
      description: string;
      icon: string;
    }>;
  };

  @Prop({ type: Object, required: true })
  growthProjection: {
    consistentDailyContent: { description: string };
  };

  @Prop({ type: String, required: true })
  niche: string;

  @Prop({ type: [String], required: true })
  platforms: string[];

  @Prop({ type: String, required: false })
  userRole?: string;
}

export const StrategySchema = SchemaFactory.createForClass(Strategy);
