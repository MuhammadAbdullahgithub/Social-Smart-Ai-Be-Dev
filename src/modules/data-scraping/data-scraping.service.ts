import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApifyService } from './apify.service';
import { DataProcessingService } from './data-processing.service';
import { InstagramService } from './instagram.service';
import { TikTokScrapingRequestDto, ProcessedTikTokDataDto } from './dto/scraping.dto';
import { StrategyData } from './types/tiktok.types';
import { UserOnboarding, UserOnboardingDocument } from '../user/user-onboarding.schema';
import { Types } from 'mongoose';

@Injectable()
export class DataScrapingService {
  private readonly logger = new Logger(DataScrapingService.name);

  constructor(
    private readonly apifyService: ApifyService,
    private readonly dataProcessingService: DataProcessingService,
    private readonly instagramService: InstagramService,
    @InjectModel(UserOnboarding.name) private userOnboardingModel: Model<UserOnboardingDocument>,
  ) {}

  /**
   * Scrape TikTok data based on user's onboarding data (userId from JWT token)
   */
  async scrapeTikTokDataByUserId(userId: string): Promise<{
    processedData: ProcessedTikTokDataDto[];
    strategyData: StrategyData;
    summary: {
      totalPosts: number;
      avgEngagement: number;
      topPerformingHashtags: string[];
      niche: string;
    };
    topHashtags: string[];
  }> {

    const userOnboarding = await this.userOnboardingModel.findOne({ userId: new Types.ObjectId(userId) });
    if (!userOnboarding) {
      throw new NotFoundException('Onboarding not found for this user');
    }

    if (!userOnboarding.niche) {
      throw new NotFoundException('User niche not found in onboarding data');
    }

    const niche = userOnboarding.niche;
    const goals = userOnboarding.goals || [];

    this.logger.log(`Found user niche: ${niche}, goals: ${goals.join(', ')}`);

    try {
      const searchQueries = niche
      console.log(searchQueries, "searchQueries")

      const apifyRequest = this.apifyService.createApifyRequest(
        niche,
        [searchQueries],
        [],
        20
      );

      const rawData = await this.apifyService.scrapeTikTokData(apifyRequest);
      
      if (rawData.length === 0) {
        throw new Error('No data found for the given criteria');
      }

      const topVideos = this.dataProcessingService.filterTopVideosByDate(rawData, 10);
      
      const processedData = this.dataProcessingService.processTikTokData(topVideos);
      
      const strategyData = this.dataProcessingService.generateStrategyData(processedData);

      const avgEngagement = processedData.reduce((sum, post) => sum + post.engagementRate, 0) / processedData.length;
      const topPerformingHashtags = strategyData.topHashtags.slice(0, 5).map(h => h.name);

      const allHashtags = new Set<string>();
      processedData.forEach(post => {
        post.hashtags.forEach(hashtag => {
          allHashtags.add(hashtag);
        });
      });

      const summary = {
        totalPosts: processedData.length,
        avgEngagement: Math.round(avgEngagement * 100) / 100,
        topPerformingHashtags,
        niche: niche,
      };

      this.logger.log(`Successfully processed ${processedData.length} TikTok posts for user ${userId}`);

      return {
        processedData: processedData as ProcessedTikTokDataDto[],
        strategyData,
        summary,
        topHashtags: Array.from(allHashtags),
      };
    } catch (error) {
      this.logger.error(`Error in TikTok data scraping for userId ${userId}:`, error);
      throw new Error(`Failed to scrape TikTok data: ${error.message}`);
    }
  }

  /**
   * Scrape Instagram data based on user's onboarding data (userId from JWT token)
   */
  async scrapeInstagramDataByUserId(userId: string): Promise<{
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
  }> {
    this.logger.log(`Starting Instagram data scraping for userId: ${userId}`);

    const userOnboarding = await this.userOnboardingModel.findOne({ userId: new Types.ObjectId(userId) });
    console.log(userOnboarding, "userOnboarding")
    if (!userOnboarding) {
      throw new NotFoundException('Onboarding not found for this user');
    }

    if (!userOnboarding.niche) {
      throw new NotFoundException('User niche not found in onboarding data');
    }

    const niche = userOnboarding.niche;
    const goals = userOnboarding.goals || [];

    this.logger.log(`Found user niche: ${niche}, goals: ${goals.join(', ')}`);

    try {
      // Scrape Instagram hashtag data directly with niche
      const rawData = await this.instagramService.scrapeInstagramHashtagData([niche.toLowerCase()]);
      
      if (rawData.length === 0) {
        throw new Error('No Instagram data found for the given criteria');
      }

      // Process the data
      const instagramData = this.instagramService.processInstagramHashtagData(rawData);

      // Find top performing hashtag
      const topPerformingHashtag = instagramData.topHashtags
        .sort((a, b) => b.postsCount - a.postsCount)[0]?.name || '';

      const summary = {
        niche: niche,
        totalHashtags: instagramData.topHashtags.length,
        topPerformingHashtag,
      };

      this.logger.log(`Successfully processed Instagram data for user ${userId}`);

      return {
        instagramData,
        summary,
      };
    } catch (error) {
      this.logger.error(`Error in Instagram data scraping for userId ${userId}:`, error);
      // Return empty data instead of throwing error to prevent process failure
      return {
        instagramData: {
          topHashtags: [],
          totalPosts: 0,
          avgPostsPerDay: 0
        },
        summary: {
          niche: niche,
          totalHashtags: 0,
          topPerformingHashtag: '',
        },
      };
    }
  }

  async scrapeAndProcessTikTokData(request: TikTokScrapingRequestDto): Promise<{
    processedData: ProcessedTikTokDataDto[];
    strategyData: StrategyData;
    summary: {
      totalPosts: number;
      avgEngagement: number;
      topPerformingHashtags: string[];
      niche: string;
    };
  }> {
    try {
      this.logger.log(`Starting TikTok data scraping for niche: ${request.niche}`);

      const apifyRequest = this.apifyService.createApifyRequest(
        request.niche,
        request.searchQueries,
        request.hashtags,
        request.resultsPerPage,
        request.oldestPostDate,
        request.newestPostDate
      );

      // Scrape data from Apify
      const rawData = await this.apifyService.scrapeTikTokData(apifyRequest);
      
      if (rawData.length === 0) {
        throw new Error('No data found for the given criteria');
      }

      // Filter top 10 newest posts
      const topVideos = this.dataProcessingService.filterTopVideosByDate(rawData, 10);
      
      // Process the data
      const processedData = this.dataProcessingService.processTikTokData(topVideos);
      
      // Generate strategy data
      const strategyData = this.dataProcessingService.generateStrategyData(processedData);

      // Calculate summary statistics
      const avgEngagement = processedData.reduce((sum, post) => sum + post.engagementRate, 0) / processedData.length;
      const topPerformingHashtags = strategyData.topHashtags.slice(0, 5).map(h => h.name);

      const summary = {
        totalPosts: processedData.length,
        avgEngagement: Math.round(avgEngagement * 100) / 100,
        topPerformingHashtags,
        niche: request.niche,
      };

      this.logger.log(`Successfully processed ${processedData.length} TikTok posts for strategy generation`);

      return {
        processedData: processedData as ProcessedTikTokDataDto[],
        strategyData,
        summary,
      };
    } catch (error) {
      this.logger.error('Error in TikTok data scraping and processing:', error);
      // Return empty data instead of throwing error to prevent process failure
      return {
        processedData: [],
        strategyData: {
          topHashtags: [],
          topCreators: [],
          contentThemes: [],
          optimalPostingTimes: [],
          viralContentPatterns: [],
          nicheInsights: {
            avgDuration: 0,
            commonAspectRatios: [],
            topMusicGenres: []
          }
        },
        summary: {
          totalPosts: 0,
          avgEngagement: 0,
          topPerformingHashtags: [],
          niche: request.niche
        }
      };
    }
  }

  /**
   * Get strategy data for a specific niche without full processing
   */
  async getNicheStrategyData(niche: string): Promise<StrategyData> {
    try {
      this.logger.log(`Getting strategy data for niche: ${niche}`);

      // Generate search queries and hashtags for the niche
      const searchQueries = this.apifyService.generateSearchQueriesFromNiche(niche);
      const hashtags = this.apifyService.generateHashtagsFromNiche(niche);

      // Create request
      const request: TikTokScrapingRequestDto = {
        niche,
        searchQueries,
        hashtags,
        resultsPerPage: 20, // Get more data for better analysis
      };

      // Scrape and process data
      const result = await this.scrapeAndProcessTikTokData(request);
      
      return result.strategyData;
    } catch (error) {
      this.logger.error(`Error getting strategy data for niche ${niche}:`, error);
      throw new Error(`Failed to get strategy data for niche ${niche}: ${error.message}`);
    }
  }

  /**
   * Analyze specific hashtags for performance
   */
  async analyzeHashtagPerformance(hashtags: string[], niche: string): Promise<{
    hashtagPerformance: Array<{
      hashtag: string;
      avgEngagement: number;
      postCount: number;
      viralScore: number;
    }>;
    recommendations: string[];
  }> {
    try {
      this.logger.log(`Analyzing hashtag performance for: ${hashtags.join(', ')}`);

      const request: TikTokScrapingRequestDto = {
        niche,
        searchQueries: [niche.toLowerCase()],
        hashtags: hashtags.map(h => h.startsWith('#') ? h : `#${h}`),
        resultsPerPage: 30,
      };

      const result = await this.scrapeAndProcessTikTokData(request);
      
      // Analyze hashtag performance
      const hashtagPerformance = hashtags.map(hashtag => {
        const cleanHashtag = hashtag.replace('#', '');
        const postsWithHashtag = result.processedData.filter(post => 
          post.hashtags.some(h => h.toLowerCase() === cleanHashtag.toLowerCase())
        );

        const avgEngagement = postsWithHashtag.length > 0 
          ? postsWithHashtag.reduce((sum, post) => sum + post.engagementRate, 0) / postsWithHashtag.length
          : 0;

        const avgViralScore = postsWithHashtag.length > 0
          ? postsWithHashtag.reduce((sum, post) => sum + post.viralScore, 0) / postsWithHashtag.length
          : 0;

        return {
          hashtag,
          avgEngagement: Math.round(avgEngagement * 100) / 100,
          postCount: postsWithHashtag.length,
          viralScore: Math.round(avgViralScore * 100) / 100,
        };
      });

      // Generate recommendations
      const topPerformingHashtags = hashtagPerformance
        .filter(h => h.postCount > 0)
        .sort((a, b) => b.avgEngagement - a.avgEngagement)
        .slice(0, 3)
        .map(h => h.hashtag);

      const recommendations = [
        `Focus on ${topPerformingHashtags.join(', ')} for better engagement`,
        `Consider trending hashtags from your niche: ${result.strategyData.topHashtags.slice(0, 3).map(h => h.name).join(', ')}`,
        `Mix popular and niche-specific hashtags for optimal reach`,
      ];

      return {
        hashtagPerformance,
        recommendations,
      };
    } catch (error) {
      this.logger.error('Error analyzing hashtag performance:', error);
      throw new Error(`Failed to analyze hashtag performance: ${error.message}`);
    }
  }
}

