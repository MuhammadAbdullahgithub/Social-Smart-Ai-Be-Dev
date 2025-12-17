import { 
  Controller, 
  Post, 
  Get, 
  Body, 
  UseGuards, 
  Param, 
  Patch,
  Query 
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { GetUser } from '../../decorator/user.decorator';
import { ContentPlanService } from './content-plan.service';
import { PostItem } from './user-posts.schema';
import { 
  GenerateWeeklyPlanDto, 
  WeeklyPlanDto, 
  ContentPostDto,
  RegeneratePostDto 
} from './dto/weekly-plan.dto';
import { PublicationProgressDto } from './dto/progress.dto';

@ApiTags('Content Plan')
@Controller('content-plan')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ContentPlanController {
  constructor(private readonly contentPlanService: ContentPlanService) {}



  @Post('generate-weekly-all-platforms')
  async generateWeeklyPlanForAllPlatforms(
    @GetUser('id') userId: string
  ): Promise<WeeklyPlanDto[]> {
    return this.contentPlanService.generateWeeklyPlanForAllPlatforms(userId);
  }


  @Patch('post/:postId/complete')
  async markPostComplete(
    @GetUser('id') userId: string,
    @Param('postId') postId: string
  ): Promise<PostItem> {
    return this.contentPlanService.markPostComplete(postId, userId);
  }


  @Post('post/:postId/regenerate')
  async regeneratePost(
    @GetUser('id') userId: string,
    @Param('postId') postId: string,
  ): Promise<PostItem> {
    return this.contentPlanService.regeneratePost(postId, userId);
  }

 

  @Get('posts/:platform')
  async getPostsByPlatform(
    @GetUser('id') userId: string,
    @Param('platform') platform: string
  ): Promise<any> {
    return this.contentPlanService.getPostsByPlatform(userId, platform);
  }

  @Get('progress')
  async getPublicationProgress(
    @GetUser('id') userId: string
  ): Promise<any> {
    return this.contentPlanService.getPublicationProgress(userId);
  }

  // @Post('scrape-niche/:niche')
  // async scrapeAndStoreNicheData(
  //   @Param('niche') niche: string
  // ): Promise<any> {
  //   return this.contentPlanService.scrapeAndStoreNicheData(niche);
  // }

  // @Get('niche-data/:niche')
  // async getStoredNicheData(
  //   @Param('niche') niche: string
  // ): Promise<any> {
  //   return this.contentPlanService.getStoredNicheData(niche);
  // }

  // @Get('niches')
  // async getAllStoredNiches(): Promise<any> {
  //   return this.contentPlanService.getAllStoredNiches();
  // }

  // @Post('scrape-all-niches')
  // async scrapeAllNiches(): Promise<any> {
  //   return this.contentPlanService.scrapeAllNiches();
  // }
  

  // @Post('scrape-specific-niches')
  // async scrapeSpecificNiches(
  //   @Body() body: { niches: string[] }
  // ): Promise<any> {
  //   return this.contentPlanService.scrapeSpecificNiches(body.niches);
  // }

}
