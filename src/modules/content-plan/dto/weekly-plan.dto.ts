import { ContentPostDto } from './content-post.dto';

export class CompletionStatsDto {
  total: number;
  completed: number;
  percentage: number;
}

export class WeeklyPlanDto {
  weekId: string;
  startDate: Date;
  endDate: Date;
  platform: string;
  completionPercentage: number;
  postsPublished: number;
  totalPosts: number;
  posts: ContentPostDto[];
  postsStats: CompletionStatsDto;
  reelsStats: CompletionStatsDto;
  createdAt: Date;
  updatedAt: Date;
}

export class GenerateWeeklyPlanDto {
  platform: string;
  numberOfPosts?: number;
  startDate?: Date;
}

export { ContentPostDto } from './content-post.dto';
export { RegeneratePostDto } from './regenerate-post.dto';
