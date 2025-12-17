import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { DataScrapingService } from './data-scraping.service';
import { ProcessedTikTokDataDto } from './dto/scraping.dto';
import { JwtAuthGuard } from 'src/guards/jwt-auth.guard';

@ApiTags('Data Scraping')
@Controller('data-scraping')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DataScrapingController {
  constructor(private readonly dataScrapingService: DataScrapingService) {}

  @Get('tiktok/scrape-by-user')
  async scrapeTikTokDataByUser(@Request() req) {
    const userId = req.user.id; // Get userId from JWT token
    return await this.dataScrapingService.scrapeTikTokDataByUserId(userId);
  }

  @Get('instagram/scrape-by-user')
  async scrapeInstagramDataByUser(@Request() req) {
    const userId = req.user.id; // Get userId from JWT token
    return await this.dataScrapingService.scrapeInstagramDataByUserId(userId);
  }
}