import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserOnboarding, UserOnboardingDocument } from '../user/user-onboarding.schema';
import { UserPosts, UserPostsDocument } from '../content-plan/user-posts.schema';
import { Strategy, StrategyDocument } from '../content-plan/strategy.schema';
import { NicheData, NicheDataDocument } from '../content-plan/niche-data.schema';
import { ContentPlanService } from '../content-plan/content-plan.service';
import { StrategyService } from '../strategy/strategy.service';
import { POSTING_FREQUENCY } from '../../constants/common.constant';

@Injectable()
export class CronService {
  private readonly logger = new Logger(CronService.name);

  constructor(
    @InjectModel(UserOnboarding.name) private userOnboardingModel: Model<UserOnboardingDocument>,
    @InjectModel(UserPosts.name) private userPostsModel: Model<UserPostsDocument>,
    @InjectModel(Strategy.name) private strategyModel: Model<StrategyDocument>,
    @InjectModel(NicheData.name) private nicheDataModel: Model<NicheDataDocument>,
    private readonly contentPlanService: ContentPlanService,
    private readonly strategyService: StrategyService,
  ) {}
private cronsEnabled(): boolean {
  return process.env.ENABLE_CRONS === 'true';
}
  @Cron('0 22 * * *', {
    name: 'generate-content-cron',
    timeZone: 'Asia/Dubai', // Middle East timezone
  })
  async handleContentGeneration() {
    if (!this.cronsEnabled()) {
    this.logger.log('Cron disabled via ENV, skipping generate-content-cron');
    return;
  }
    this.logger.log('Starting daily content generation cron job...');
    
    try {
      // Get all users with completed onboarding
      const users = await this.getUsersForContentGeneration();

      console.log(users, "users===>");
      
      this.logger.log(`Found ${users.length} users for content generation`);

      for (const user of users) {
        try {
          await this.processUserContentGeneration(user);
        } catch (error) {
          this.logger.error(`Error processing user ${user.userId}: ${error.message}`);
        }
      }

      this.logger.log('Content generation cron job completed');
    } catch (error) {
      this.logger.error('Error in content generation cron job:', error);
    }
  }

  // Cron job to re-scrape niche data every 30 days (runs on 1st of each month)
  @Cron('0 2 1 * *', {
    name: 'niche-data-rescrape-cron',
    timeZone: 'Asia/Dubai', // Middle East timezone
  })
  async handleNicheDataReScraping() {
    if (!this.cronsEnabled()) {
    this.logger.log('Cron disabled via ENV, skipping generate-content-cron');
    return;
  }
    this.logger.log('Starting monthly niche data re-scraping cron job...');
    
    try {
      // Get all unique niches from the database
      const niches = await this.getAllUniqueNiches();
      
      this.logger.log(`Found ${niches.length} niches to re-scrape`);
      
      let successCount = 0;
      let errorCount = 0;
      
      for (const niche of niches) {
        try {
          await this.reScrapeNicheData(niche);
          successCount++;
          this.logger.log(`Successfully re-scraped data for niche: ${niche}`);
        } catch (error) {
          errorCount++;
          this.logger.error(`Error re-scraping data for niche ${niche}: ${error.message}`);
          // Continue with other niches even if one fails
        }
      }
      
      this.logger.log(`Niche data re-scraping completed. Success: ${successCount}, Errors: ${errorCount}`);
    } catch (error) {
      this.logger.error('Error in niche data re-scraping cron job:', error);
    }
  }

  private async getUsersForContentGeneration() {
    // Get all users with completed onboarding
    const users = await this.userOnboardingModel.find({
      postingFrequency: { $exists: true, $ne: null }
    }).populate('userId', 'email firstName lastName');

    return users;
  }

  private async processUserContentGeneration(userOnboarding: UserOnboardingDocument) {
    const userId = userOnboarding.userId._id || userOnboarding.userId;
    const frequency = userOnboarding.postingFrequency;

    this.logger.log(`Processing user ${userId} with frequency: ${frequency}`);

    // Check if we should generate content based on frequency
    if (!frequency || !this.shouldGenerateContent(frequency)) {
      this.logger.log(`Skipping user ${userId} - frequency not due for generation`);
      return;
    }

    try {
      // Generate strategy (always update)
      await this.generateStrategyForUser(userId);

      // Generate weekly content for all platforms
      await this.generateWeeklyContentForUser(userId);

      // Only clean up old posts AFTER successful content generation
      await this.cleanupOldUserPosts(userId);
      
      this.logger.log(`Successfully generated content for user ${userId}`);
    } catch (error) {
      this.logger.error(`Failed to generate content for user ${userId}: ${error.message}`);
      // Don't clean up old posts if content generation failed
      throw error;
    }
  }

  private shouldGenerateContent(frequency: string): boolean {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 = Sunday, 1 = Monday, etc.

    switch (frequency) {
      case POSTING_FREQUENCY.DAILY:
        console.log(dayOfWeek, "dayOfWeek===>");
        return true; // Generate every day
      
      case POSTING_FREQUENCY.THREE_TO_FOUR_WEEKLY:
        // Generate 3-4 times per week (Mon, Wed, Fri, Sun)
        console.log(dayOfWeek, "dayOfWeek===>");
        return [1, 3, 5, 0].includes(dayOfWeek);
      
      case POSTING_FREQUENCY.ONE_TO_TWO_WEEKLY:
        console.log(dayOfWeek, "dayOfWeek===>");
        // Generate 1-2 times per week (Mon, Thu)
        return [1, 4].includes(dayOfWeek);
      
      case POSTING_FREQUENCY.FLEXIBLE:
        console.log(dayOfWeek, "dayOfWeek===>");
        // Generate once per week (Monday)
        return dayOfWeek === 1;
      
      default:
        return false;
    }
  }

  private async cleanupOldUserPosts(userId: Types.ObjectId) {
    const currentWeekId = this.getCurrentWeekId();
    
    // Delete all user posts that are not from the current week
    const result = await this.userPostsModel.deleteMany({
      userId: userId,
      weekId: { $ne: currentWeekId }
    });

    this.logger.log(`Cleaned up ${result.deletedCount} old user posts for user ${userId}`);
  }

  private async generateStrategyForUser(userId: Types.ObjectId) {
    try {
      const userIdString = userId.toString();
      this.logger.log(`Generating strategy for user ${userIdString}`);
      await this.strategyService.generateStrategy(userIdString);
      this.logger.log(`Strategy generated successfully for user ${userIdString}`);
    } catch (error) {
      this.logger.error(`Error generating strategy for user ${userId}: ${error.message}`);
    }
  }

  private async generateWeeklyContentForUser(userId: Types.ObjectId) {
    try {
      const userIdString = userId.toString();
      this.logger.log(`Generating weekly content for user ${userIdString}`);
      await this.contentPlanService.generateWeeklyPlanForAllPlatforms(userIdString);
      this.logger.log(`Weekly content generated successfully for user ${userIdString}`);
    } catch (error) {
      this.logger.error(`Error generating weekly content for user ${userId}: ${error.message}`);
    }
  }

  private getCurrentWeekId(): string {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    const weekStart = new Date(now.setDate(diff));
    return weekStart.toISOString().split('T')[0];
  }

  // Manual trigger for testing
  async triggerContentGeneration() {
    this.logger.log('Manually triggering content generation...');
    await this.handleContentGeneration();
  }

  // Get cron job status
  async getCronJobStatus() {
    return {
      status: 'active',
      lastRun: new Date(),
      nextRun: this.getNextCronRun(),
      timezone: 'Asia/Dubai'
    };
  }

  private getNextCronRun(): Date {
    const now = new Date();
    const nextRun = new Date(now);
    nextRun.setUTCHours(22, 0, 0, 0); // 22:00 UTC = 1:00 AM Middle East time
    
    if (nextRun <= now) {
      nextRun.setDate(nextRun.getDate() + 1);
    }
    
    return nextRun;
  }

  /**
   * Get all unique niches from the database
   */
  private async getAllUniqueNiches(): Promise<string[]> {
    try {
      // Get niches from NicheData collection
      const nicheDataNiches = await this.nicheDataModel.distinct('niche', { isActive: true });
      
      // Get niches from UserOnboarding collection
      const userOnboardingNiches = await this.userOnboardingModel.distinct('niche', { 
        niche: { $exists: true, $ne: null } 
      });
      
      // Combine and deduplicate
      const allNiches = [...new Set([...nicheDataNiches, ...userOnboardingNiches])];
      
      this.logger.log(`Found ${allNiches.length} unique niches: ${allNiches.join(', ')}`);
      return allNiches;
    } catch (error) {
      this.logger.error('Error getting unique niches:', error);
      return [];
    }
  }

  /**
   * Re-scrape data for a specific niche with error handling to preserve old data
   */
  private async reScrapeNicheData(niche: string): Promise<void> {
    let currentNicheData: NicheDataDocument | null = null;
    
    try {
      this.logger.log(`Starting re-scraping for niche: ${niche}`);
      
      // Get current niche data to preserve it in case of failure
      currentNicheData = await this.nicheDataModel.findOne({ niche, isActive: true });
      
      if (!currentNicheData) {
        this.logger.log(`No existing data found for niche: ${niche}. Creating new data...`);
        await this.contentPlanService.scrapeAndStoreNicheData(niche);
        return;
      }
      
      this.logger.log(`Existing data found for niche: ${niche}. Last updated: ${currentNicheData.lastUpdated}`);
      
      // Attempt to re-scrape the data
      await this.contentPlanService.scrapeAndStoreNicheData(niche);
      
      this.logger.log(`Successfully re-scraped and updated data for niche: ${niche}`);
      
    } catch (error) {
      this.logger.error(`Failed to re-scrape data for niche ${niche}: ${error.message}`);
      
      // If there was existing data, ensure it remains active
      if (currentNicheData) {
        await this.nicheDataModel.updateOne(
          { niche },
          { 
            $set: { 
              isActive: true,
              // Keep the lastUpdated timestamp as is to preserve when it was last successfully updated
            }
          }
        );
        this.logger.log(`Preserved existing data for niche: ${niche} due to scraping failure`);
      }
      
      // Re-throw the error so it can be caught by the calling method
      throw error;
    }
  }

  // Manual trigger for niche data re-scraping (for testing)
  async triggerNicheDataReScraping() {
    this.logger.log('Manually triggering niche data re-scraping...');
    await this.handleNicheDataReScraping();
  }

  // Weekly cron job to generate strategies and content plans for all users
  @Cron('1 0 * * 1', {
    name: 'weekly-strategy-content-cron',
    timeZone: 'Asia/Dubai', // Middle East timezone - Monday 12:01 AM
  })
  async handleWeeklyStrategyAndContentGeneration() {
    if (!this.cronsEnabled()) {
    this.logger.log('Cron disabled via ENV, skipping generate-content-cron');
    return;
  }
    this.logger.log('Starting weekly strategy and content generation cron job...');
    
    try {
      // Get all users with completed onboarding
      const users = await this.getUsersForContentGeneration();

      this.logger.log(`Found ${users.length} users for weekly strategy and content generation`);

      let successCount = 0;
      let errorCount = 0;

      for (const user of users) {
        try {
          await this.processUserWeeklyGeneration(user);
          successCount++;
        } catch (error) {
          errorCount++;
          this.logger.error(`Error processing user ${user.userId} for weekly generation: ${error.message}`);
        }
      }

      this.logger.log(`Weekly strategy and content generation completed. Success: ${successCount}, Errors: ${errorCount}`);
    } catch (error) {
      this.logger.error('Error in weekly strategy and content generation cron job:', error);
    }
  }

  private async processUserWeeklyGeneration(userOnboarding: UserOnboardingDocument) {
    const userId = userOnboarding.userId._id || userOnboarding.userId;
    const frequency = userOnboarding.postingFrequency;

    this.logger.log(`Processing weekly generation for user ${userId} with frequency: ${frequency}`);

    // Check if we should generate strategy and content based on frequency
    if (!frequency || !this.shouldGenerateWeeklyContent(frequency)) {
      this.logger.log(`Skipping user ${userId} - frequency not due for weekly generation`);
      return;
    }

    try {
      // Generate fresh strategy (always update for weekly generation)
      await this.generateStrategyForUser(userId);

      // Generate fresh weekly content for all platforms
      await this.generateWeeklyContentForUser(userId);
      
      this.logger.log(`Successfully generated weekly strategy and content for user ${userId}`);
    } catch (error) {
      this.logger.error(`Failed to generate weekly content for user ${userId}: ${error.message}`);
      throw error;
    }
  }

  private shouldGenerateWeeklyContent(frequency: string): boolean {
    // For weekly generation, we generate for all users regardless of frequency
    // This ensures all users get fresh strategies and content plans every Monday
    switch (frequency) {
      case POSTING_FREQUENCY.DAILY:
      case POSTING_FREQUENCY.THREE_TO_FOUR_WEEKLY:
      case POSTING_FREQUENCY.ONE_TO_TWO_WEEKLY:
      case POSTING_FREQUENCY.FLEXIBLE:
        return true; // Generate for all users weekly
      
      default:
        return false;
    }
  }

  // Manual trigger for weekly strategy and content generation (for testing)
  async triggerWeeklyStrategyAndContentGeneration() {
    this.logger.log('Manually triggering weekly strategy and content generation...');
    await this.handleWeeklyStrategyAndContentGeneration();
  }
}
