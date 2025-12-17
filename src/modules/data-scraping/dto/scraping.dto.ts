import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, IsOptional, IsEnum, IsDateString } from 'class-validator';
import { NICHE } from 'src/constants/common.constant';

export class TikTokScrapingRequestDto {
  @ApiProperty({ 
    description: 'Niche to scrape content for',
    enum: NICHE,
    example: NICHE.TRAVEL
  })
  @IsEnum(NICHE)
  niche: string;

  @ApiProperty({ 
    description: 'Search queries related to the niche',
    type: [String],
    example: ['travel', 'nature', 'travelogue']
  })
  @IsArray()
  @IsString({ each: true })
  searchQueries: string[];

  @ApiProperty({ 
    description: 'Hashtags to include in search',
    type: [String],
    example: ['#travelvideo', '#travel', '#nature']
  })
  @IsArray()
  @IsString({ each: true })
  hashtags: string[];

  @ApiProperty({ 
    description: 'Number of results per page',
    example: 10,
    required: false
  })
  @IsOptional()
  resultsPerPage?: number = 10;

  @ApiProperty({ 
    description: 'Oldest post date (ISO string)',
    example: '2025-09-04T00:00:00.000Z',
    required: false
  })
  @IsOptional()
  @IsDateString()
  oldestPostDate?: string;

  @ApiProperty({ 
    description: 'Newest post date (ISO string)',
    example: '2025-09-11T00:00:00.000Z',
    required: false
  })
  @IsOptional()
  @IsDateString()
  newestPostDate?: string;
}

export class ProcessedTikTokDataDto {
  @ApiProperty({ description: 'Video ID' })
  id: string;

  @ApiProperty({ description: 'Video text content' })
  text: string;

  @ApiProperty({ description: 'Creation time in ISO format' })
  createTimeISO: string;

  @ApiProperty({ description: 'Author information' })
  authorMeta: {
    id: string;
    name: string;
    nickName: string;
    verified: boolean;
    signature: string;
    fans: number;
    heart: number;
    video: number;
  };

  @ApiProperty({ description: 'Video metrics' })
  metrics: {
    diggCount: number;
    shareCount: number;
    playCount: number;
    collectCount: number;
    commentCount: number;
  };

  @ApiProperty({ description: 'Extracted hashtags' })
  hashtags: string[];

  @ApiProperty({ description: 'Search query that found this video' })
  searchQuery: string;

  @ApiProperty({ description: 'Video duration in seconds' })
  duration: number;

  @ApiProperty({ description: 'Video dimensions' })
  dimensions: {
    height: number;
    width: number;
  };

  @ApiProperty({ description: 'Engagement rate percentage' })
  engagementRate: number;

  @ApiProperty({ description: 'Viral score based on multiple factors' })
  viralScore: number;
}
