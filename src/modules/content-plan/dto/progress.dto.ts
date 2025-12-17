import { ApiProperty } from '@nestjs/swagger';

export class ProgressStatsDto {
  @ApiProperty({ description: 'Total number of content items (posts + reels)' })
  totalContent: number;

  @ApiProperty({ description: 'Number of completed content items' })
  completedContent: number;

  @ApiProperty({ description: 'Completion percentage (0-100)' })
  completionPercentage: number;

  @ApiProperty({ description: 'Number of completed posts' })
  postsCompleted: number;

  @ApiProperty({ description: 'Total number of posts' })
  totalPosts: number;

  @ApiProperty({ description: 'Number of completed reels' })
  reelsCompleted: number;

  @ApiProperty({ description: 'Total number of reels' })
  totalReels: number;
}

export class ContentItemStatusDto {
  @ApiProperty({ description: 'Content item ID' })
  id: string;

  @ApiProperty({ description: 'Content title' })
  title: string;

  @ApiProperty({ description: 'Day of the week' })
  day: string;

  @ApiProperty({ description: 'Scheduled date' })
  date: string;

  @ApiProperty({ description: 'Content type (Post or Reel)' })
  contentType: string;

  @ApiProperty({ description: 'Whether the content is completed' })
  isCompleted: boolean;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt: Date;
}

export class PublicationProgressDto {
  @ApiProperty({ description: 'Platform name' })
  platform: string;

  @ApiProperty({ description: 'Week ID' })
  weekId: string;

  @ApiProperty({ type: ProgressStatsDto, description: 'Progress statistics' })
  progress: ProgressStatsDto;

  @ApiProperty({ type: [ContentItemStatusDto], description: 'Posts with completion status' })
  posts: ContentItemStatusDto[];

  @ApiProperty({ type: [ContentItemStatusDto], description: 'Reels with completion status' })
  reels: ContentItemStatusDto[];

  @ApiProperty({ description: 'Last updated timestamp' })
  lastUpdated: Date;
}
