import { Controller, Post, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { CronService } from './cron.service';

@ApiTags('Cron Jobs')
@Controller('cron')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CronController {
  constructor(private readonly cronService: CronService) {}

  @Post('trigger-content-generation')
  @ApiOperation({ summary: 'Manually trigger content generation for all users' })
  @ApiResponse({ status: 200, description: 'Content generation triggered successfully' })
  async triggerContentGeneration() {
    await this.cronService.triggerContentGeneration();
    return {
      success: true,
      message: 'Content generation triggered successfully',
      timestamp: new Date()
    };
  }

  @Get('status')
  @ApiOperation({ summary: 'Get cron job status and next run time' })
  @ApiResponse({ status: 200, description: 'Cron job status retrieved successfully' })
  async getCronJobStatus() {
    return this.cronService.getCronJobStatus();
  }

  @Post('trigger-niche-rescraping')
  @ApiOperation({ summary: 'Manually trigger niche data re-scraping for all niches' })
  @ApiResponse({ status: 200, description: 'Niche data re-scraping triggered successfully' })
  async triggerNicheDataReScraping() {
    await this.cronService.triggerNicheDataReScraping();
    return {
      success: true,
      message: 'Niche data re-scraping triggered successfully',
      timestamp: new Date()
    };
  }

  @Post('trigger-weekly-strategy-content')
  @ApiOperation({ summary: 'Manually trigger weekly strategy and content generation for all users' })
  @ApiResponse({ status: 200, description: 'Weekly strategy and content generation triggered successfully' })
  async triggerWeeklyStrategyAndContentGeneration() {
    await this.cronService.triggerWeeklyStrategyAndContentGeneration();
    return {
      success: true,
      message: 'Weekly strategy and content generation triggered successfully',
      timestamp: new Date()
    };
  }
}
