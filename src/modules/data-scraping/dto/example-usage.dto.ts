import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, IsOptional } from 'class-validator';
import { NICHE, GOAL } from 'src/constants/common.constant';

export class ExampleTikTokAnalysisDto {
  @ApiProperty({ 
    description: 'User niche from onboarding',
    enum: NICHE,
    example: NICHE.TRAVEL
  })
  niche: string;

  @ApiProperty({ 
    description: 'User goals from onboarding',
    enum: GOAL,
    isArray: true,
    example: [GOAL.GROW_FOLLOWERS, GOAL.BOOST_ENGAGEMENT]
  })
  goals: string[];

  @ApiProperty({ 
    description: 'Custom search queries (optional)',
    type: [String],
    required: false,
    example: ['travel tips', 'wanderlust', 'adventure']
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customSearchQueries?: string[];

  @ApiProperty({ 
    description: 'Custom hashtags to analyze (optional)',
    type: [String],
    required: false,
    example: ['#travel', '#wanderlust', '#adventure']
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customHashtags?: string[];
}

export class TikTokAnalysisResponseDto {
  @ApiProperty({ description: 'Processed TikTok data' })
  processedData: any[];

  @ApiProperty({ description: 'Strategy insights and recommendations' })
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

  @ApiProperty({ description: 'Summary statistics' })
  summary: {
    totalPosts: number;
    avgEngagement: number;
    topPerformingHashtags: string[];
    niche: string;
  };
}

