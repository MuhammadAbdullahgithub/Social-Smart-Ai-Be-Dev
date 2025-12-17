import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { CONFIG } from '../../constants/config.constant';
import { UserOnboarding, UserOnboardingDocument } from '../user/user-onboarding.schema';
import { DataScrapingService } from '../data-scraping/data-scraping.service';
import { ContentPost, ContentPostDocument } from './content-post.schema';
import { Strategy, StrategyDocument } from './strategy.schema';
import { UserPosts, UserPostsDocument, PostItem } from './user-posts.schema';
import { NicheData, NicheDataDocument } from './niche-data.schema';
import {
  WeeklyPlanDto,
  ContentPostDto,
  GenerateWeeklyPlanDto,
  RegeneratePostDto
} from './dto/weekly-plan.dto';
import { PublicationProgressDto } from './dto/progress.dto';
import { SerializeHttpResponse } from 'src/utils/serializer';
import { NICHE } from 'src/constants/common.constant';

@Injectable()
export class ContentPlanService {
  private readonly logger = new Logger(ContentPlanService.name);
  private openai: OpenAI;

  constructor(
    @InjectModel(ContentPost.name) private contentPostModel: Model<ContentPostDocument>,
    @InjectModel(Strategy.name) private strategyModel: Model<StrategyDocument>,
    @InjectModel(UserPosts.name) private userPostsModel: Model<UserPostsDocument>,
    @InjectModel(NicheData.name) private nicheDataModel: Model<NicheDataDocument>,
    @InjectModel(UserOnboarding.name) private userOnboardingModel: Model<UserOnboardingDocument>,
    private readonly dataScrapingService: DataScrapingService,
    private readonly configService: ConfigService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>(CONFIG.OPENAI_API_KEY),
    });
  }

  async generateWeeklyPlan(
    userId: string,
    generateWeeklyPlanDto: GenerateWeeklyPlanDto
  ): Promise<any> {
    this.logger.log(`Generating weekly plan for user: ${userId}, platform: ${generateWeeklyPlanDto.platform}`);

    // Get user onboarding data
    const userOnboarding = await this.userOnboardingModel.findOne({
      userId: new Types.ObjectId(userId)
    });

    if (!userOnboarding) {
      throw new NotFoundException('User onboarding data not found');
    }

    // Check if user has both platforms selected
    const userPlatforms = userOnboarding.platforms || [];
    const shouldGenerateForBothPlatforms = userPlatforms.length > 1 &&
      userPlatforms.includes('TikTok') &&
      userPlatforms.includes('Instagram');

    // Get platform data from stored niche data (no more Apify calls!)
    const platformData = await this.getStoredNicheDataForPlatform(userOnboarding.niche || 'General', generateWeeklyPlanDto.platform);

    // Generate 14 posts (7 posts + 7 reels) using AI
    const generateDto = {
      ...generateWeeklyPlanDto,
      numberOfPosts: 14
    };

    const posts = await this.generatePostsWithAI(
      userOnboarding,
      platformData,
      generateDto
    );

    // Calculate week dates
    const startDate = generateWeeklyPlanDto.startDate || this.getWeekStartDate();
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 6);

    const weekId = this.generateWeekId(startDate);

    // Save posts to database
    const savedPosts = await this.savePostsToDatabase(userId, posts, weekId, userOnboarding.niche || 'General');

    // Calculate completion percentage
    const completionPercentage = this.calculateCompletionPercentage(savedPosts);

    const postsStats = {
      total: savedPosts.length,
      completed: savedPosts.filter(post => post.isCompleted).length,
      percentage: completionPercentage
    };

    const reelsStats = {
      total: 0,
      completed: 0,
      percentage: 0
    };

    return {
      weekId,
      startDate,
      endDate,
      platform: generateWeeklyPlanDto.platform,
      completionPercentage,
      postsPublished: savedPosts.filter(post => post.isCompleted).length,
      totalPosts: savedPosts.length,
      posts: savedPosts.map(post => this.mapToContentPostDto(post)),
      postsStats,
      reelsStats,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }

  async generateWeeklyPlanForAllPlatforms(userId: string): Promise<any> {
    this.logger.log(`Generating weekly plans for all platforms for user: ${userId}`);

    // Get user onboarding data
    const userOnboarding = await this.userOnboardingModel.findOne({
      userId: new Types.ObjectId(userId)
    });

    if (!userOnboarding) {
      throw new NotFoundException('User onboarding data not found');
    }

    const userPlatforms = userOnboarding.platforms || [];

    if (userPlatforms.length === 0) {
      throw new NotFoundException('No platforms selected in onboarding');
    }

    this.logger.log(`User selected platforms: ${userPlatforms.join(', ')}`);

    const plans: WeeklyPlanDto[] = [];
    const weekId = this.getCurrentWeekId();
    const startDate = this.getWeekStartDate();

    // Generate strategy first (only once)
    const strategyData = await this.generateStrategyData(userOnboarding);
    await this.saveStrategy(userId, strategyData);

    // Generate content for each platform
    for (const platform of userPlatforms) {
      this.logger.log(`Generating content for platform: ${platform}`);

      // Get platform-specific data from stored niche data (no more Apify calls!)
      const platformData = await this.getStoredNicheDataForPlatform(userOnboarding.niche || 'General', platform);

      // Generate 7 posts and 7 reels (14 total pieces of content)
      const generatedContent = await this.generatePostsWithAI(
        userOnboarding,
        platformData,
        { platform, numberOfPosts: 14, startDate }
      );

      const posts = generatedContent.filter(item => item.contentType === 'Post').slice(0, 7);
      const reels = generatedContent.filter(item => item.contentType === 'Reel').slice(0, 7);

      const postItems = posts.map((post, index) => this.transformToPostItem(post, startDate, index));
      const reelItems = reels.map((reel, index) => this.transformToPostItem(reel, startDate, index));

      await this.saveUserPosts(userId, platform, postItems, reelItems, weekId, userOnboarding.niche || 'General');

      const allItems = [...postItems, ...reelItems];
      const completionPercentage = this.calculateCompletionPercentageFromItems(allItems);

      const postsStats = {
        total: postItems.length,
        completed: postItems.filter(item => item.isCompleted).length,
        percentage: this.calculateCompletionPercentageFromItems(postItems)
      };

      const reelsStats = {
        total: reelItems.length,
        completed: reelItems.filter(item => item.isCompleted).length,
        percentage: this.calculateCompletionPercentageFromItems(reelItems)
      };

      const weeklyPlan: WeeklyPlanDto = {
        weekId,
        startDate,
        endDate: new Date(startDate.getTime() + 6 * 24 * 60 * 60 * 1000),
        platform,
        completionPercentage,
        postsPublished: allItems.filter(item => item.isCompleted).length,
        totalPosts: allItems.length,
        posts: allItems.map(item => this.mapPostItemToContentPostDto(item, platform)),
        postsStats,
        reelsStats,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      plans.push(weeklyPlan);
    }

    this.logger.log(`Successfully generated plans for ${plans.length} platforms`);
    return SerializeHttpResponse(plans, HttpStatus.OK, 'Plans generated successfully');
  }

  private async generateStrategyData(userOnboarding: UserOnboardingDocument): Promise<any> {
    // Get TikTok data for strategy generation from stored niche data (no more Apify calls!)
    const tiktokData = await this.getStoredNicheDataForPlatform(userOnboarding.niche || 'General', 'TikTok');

    const prompt = this.buildStrategyPrompt(userOnboarding, tiktokData, null);

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4.1",
        messages: [
          {
            role: "system",
            content: "You are an expert social media strategist who creates comprehensive content strategies based on user data, niche analysis, and platform insights. Always respond with valid JSON that matches the required structure."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 1000,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response from OpenAI');
      }

      // Extract JSON from response (handle markdown code blocks)
      const jsonResponse = this.extractJsonFromResponse(response);

      const strategyData = JSON.parse(jsonResponse);

      return {
        strategyBreakdown: strategyData.strategyBreakdown,
        contentPillars: strategyData.contentPillars,
        contentMix: strategyData.contentMix,
        optimizationTips: strategyData.optimizationTips,
        niche: userOnboarding.niche,
        platforms: userOnboarding.platforms
      };
    } catch (error) {
      this.logger.error('Error generating strategy with AI:', error);
      throw new Error(`Failed to generate strategy: ${error.message}`);
    }
  }

  private buildStrategyPrompt(userOnboarding: UserOnboardingDocument, tiktokData: any, instagramData: any): string {
    return `
Create a comprehensive social media strategy based on the following data:

USER PROFILE:
- Niche: ${userOnboarding.niche}
- Goals: ${userOnboarding.goals?.join(', ') || 'Not specified'}
- Platforms: ${userOnboarding.platforms?.join(', ') || 'Not specified'}
- Posting Frequency: ${userOnboarding.postingFrequency || 'Not specified'}
- Brand Voice: ${userOnboarding.brandVoice || 'Not specified'}

TIKTOK INSIGHTS:
- Top Hashtags: ${tiktokData.strategyData.topHashtags.slice(0, 10).map(h => h.name).join(', ')}
- Top Creators: ${tiktokData.strategyData.topCreators.slice(0, 5).map(c => c.nickName).join(', ')}
- Average Engagement: ${tiktokData.summary.avgEngagement}%
- Optimal Posting Times: ${tiktokData.strategyData.optimalPostingTimes.slice(0, 3).map(t => `${t.hour}:00`).join(', ')}

Please create a strategy with the following structure (respond with valid JSON only):

{
  "strategyBreakdown": {
    "nicheOpportunity": {
      "description": "Analyze the niche opportunity based on data insights"
    },
    "goals": {
      "description": "Align user goals with platform-specific strategies"
    },
    "idealAudience": {
      "description": "Define the ideal audience based on data analysis"
    },
    "strategicEdge": {
      "description": "Identify the user's competitive advantage"
    },
    "why": {
      "description": "Explain why this strategy is important for growing community & brand visibility in the ${userOnboarding.niche} niche"
    },
    "how": {
      "description": "Describe how to implement daily content optimized for trends + engagement hooks"
    },
    "who": {
      "description": "Define who the target audience is (e.g., beauty enthusiasts, skincare + makeup lovers)"
    },
    "where": {
      "description": "Specify where to implement this strategy (e.g., Instagram Reels/Stories/Carousels + TikTok Trends/Duets)"
    }
  },
  "contentPillars": {
    "pillars": [
      {
        "name": "Educational",
        "description": "Share tutorials, tips, and how-to content",
        "icon": "graduation-cap"
      },
      {
        "name": "Inspirational", 
        "description": "Showcase transformations and relatable journeys",
        "icon": "lightbulb"
      },
      {
        "name": "Personal Insight",
        "description": "Share routines, confessions, and personal perspectives",
        "icon": "star"
      },
      {
        "name": "Trend-jacking",
        "description": "Remix viral formats with unique twist",
        "icon": "refresh"
      }
    ],
    "btsPersonal": {
      "description": "Authentic routine and journey content that shows behind-the-scenes and personal experiences"
    },
    "valueTips": {
      "description": "Hacks, tutorials, and product reviews that provide value to the audience"
    },
    "trendyRelatable": {
      "description": "Memes, challenges, and stitches that are trendy and relatable to the target audience"
    },
    "community": {
      "description": "Collaborations, user-generated content, and Q&A sessions to build community engagement"
    }
  },
  "contentMix": {
    "mix": [
      {
        "name": "Trending Content",
        "description": "Leverage viral formats in your niche",
        "percentage": 35
      },
      {
        "name": "Educational",
        "description": "Share valuable tutorials and insights", 
        "percentage": 35
      },
      {
        "name": "Personal",
        "description": "Storytelling, routines, and personal POVs",
        "percentage": 20
      },
      {
        "name": "Trust-Building",
        "description": "Testimonials and proof of expertise",
        "percentage": 10
      }
    ]
  },
  "optimizationTips": {
    "tips": [
      {
        "name": "Best Posting Times",
        "description": "Optimal times based on audience activity",
        "icon": "clock"
      },
      {
        "name": "Hook Templates",
        "description": "Effective hook templates for your niche",
        "icon": "question-mark"
      },
      {
        "name": "Video Length",
        "description": "Optimal video lengths for each platform",
        "icon": "video-camera"
      },
      {
        "name": "Common Pitfalls",
        "description": "Things to avoid in your niche",
        "icon": "warning"
      }
    ]
  },
  "growthProjection": {
    "consistentDailyContent": {
      "description": "Consistent daily content across both platforms will lead to higher reach, follower growth, and stronger engagement loops (saves, shares, comments)"
    }
  }
}

Make the descriptions specific to the ${userOnboarding.niche} niche and incorporate the actual data insights provided. Be actionable and specific.
`;
  }

  private transformToPostItem(post: any, startDate: Date, index: number): PostItem {
    const scheduledDate = new Date(startDate.getTime() + index * 24 * 60 * 60 * 1000);
    const dateString = scheduledDate.toISOString().split('T')[0];
    const dayName = this.getDayNameFromDate(dateString);

    return {
      id: this.generateId(),
      day: dayName,
      date: dateString,
      title: post.title,
      contentType: post.contentType,
      hook: post.hook,
      caption: post.caption,
      hashtags: post.hashtags,
      contentPillar: post.contentPillar,
      isCompleted: false,
      engagementScore: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }

  private mapPostItemToContentPostDto(item: PostItem, platform: string): ContentPostDto {
    return {
      id: item.id,
      platform: platform,
      day: item.day,
      title: item.title,
      contentType: item.contentType,
      hook: item.hook,
      caption: item.caption,
      hashtags: item.hashtags,
      isCompleted: item.isCompleted,
      scheduledDate: new Date(item.date),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    };
  }

  async saveStrategy(userId: string, strategyData: any): Promise<void> {
    const strategy = {
      userId: new Types.ObjectId(userId),
      strategyBreakdown: strategyData.strategyBreakdown,
      contentPillars: strategyData.contentPillars,
      contentMix: strategyData.contentMix,
      optimizationTips: strategyData.optimizationTips,
      niche: strategyData.niche,
      platforms: strategyData.platforms
    };

    // Replace existing strategy (upsert)
    await this.strategyModel.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      strategy,
      { upsert: true, new: true }
    );
  }

  async saveUserPosts(userId: string, platform: string, posts: any[], reels: any[], weekId: string, niche: string): Promise<void> {
    const userPosts = {
      userId: new Types.ObjectId(userId),
      platform: platform,
      posts: posts,
      reels: reels,
      weekId: weekId,
      niche: niche,
      completionPercentage: this.calculateCompletionPercentageFromItems([...posts, ...reels]),
      postsPublished: [...posts, ...reels].filter(item => item.isCompleted).length,
      totalPosts: posts.length + reels.length
    };

    // Replace existing posts for this user and platform (upsert)
    await this.userPostsModel.findOneAndUpdate(
      {
        userId: new Types.ObjectId(userId),
        platform: platform,
        weekId: weekId
      },
      userPosts,
      { upsert: true, new: true }
    );
  }

  async regeneratePostByDate(userId: string, platform: string, date: string, contentType: 'post' | 'reel'): Promise<PostItem> {
    // Get user onboarding data
    const userOnboarding = await this.userOnboardingModel.findOne({
      userId: new Types.ObjectId(userId)
    });

    if (!userOnboarding) {
      throw new NotFoundException('User onboarding data not found');
    }

    // Get platform data from stored niche data (no more Apify calls!)
    const platformData = await this.getStoredNicheDataForPlatform(userOnboarding.niche || 'General', platform);

    // Generate single post/reel for the date
    const generatedContent = await this.generateSinglePostForDate(
      userOnboarding,
      platformData,
      platform,
      contentType,
      date
    );

    // Update the specific post/reel in database
    const weekId = this.getWeekStartFromDate(date);
    const updateField = contentType === 'post' ? 'posts' : 'reels';

    const userPosts = await this.userPostsModel.findOne({
      userId: new Types.ObjectId(userId),
      platform: platform,
      weekId: weekId
    });

    if (userPosts) {
      const items = userPosts[updateField] as PostItem[];
      const itemIndex = items.findIndex(item => item.date === date);

      if (itemIndex !== -1) {
        items[itemIndex] = generatedContent;
        await userPosts.save();
      }
    }

    return generatedContent;
  }

  private async generateSinglePostForDate(
    userOnboarding: UserOnboardingDocument,
    platformData: any,
    platform: string,
    contentType: 'post' | 'reel',
    date: string
  ): Promise<PostItem> {
    const dayName = this.getDayNameFromDate(date);
    const prompt = this.buildSinglePostPrompt(userOnboarding, platformData, platform, contentType, dayName);

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4.1",
        messages: [
          {
            role: "system",
            content: "You are an expert social media content creator. Generate engaging content for the specified date and content type."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.8,
        max_tokens: 1000,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response from OpenAI');
      }

      // Extract JSON from response (handle markdown code blocks)
      const jsonResponse = this.extractJsonFromResponse(response);
      const postData = JSON.parse(jsonResponse);

      return {
        id: this.generateId(),
        day: dayName,
        date: date,
        title: postData.title,
        contentType: contentType === 'post' ? 'Post' : 'Reel',
        hook: postData.hook,
        caption: postData.caption,
        hashtags: postData.hashtags,
        contentPillar: postData.contentPillar,
        isCompleted: false,
        engagementScore: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    } catch (error) {
      this.logger.error('Error generating single post:', error);
      throw new Error(`Failed to generate post: ${error.message}`);
    }
  }

  private buildSinglePostPrompt(
    userOnboarding: UserOnboardingDocument,
    platformData: any,
    platform: string,
    contentType: 'post' | 'reel',
    dayName: string
  ): string {
    let platformInsights = '';
    if (platform === 'TikTok') {
      platformInsights = `
TIKTOK INSIGHTS:
- Top Hashtags: ${platformData.strategyData.topHashtags.slice(0, 10).map(h => h.name).join(', ')}
- Optimal Posting Times: ${platformData.strategyData.optimalPostingTimes.slice(0, 3).map(t => `${t.hour}:00`).join(', ')}
- Average Engagement: ${platformData.summary.avgEngagement}%
`;
    } else {
      platformInsights = `
INSTAGRAM INSIGHTS:
- Top Hashtag: ${platformData.summary.topPerformingHashtag}
- Related Hashtags: ${platformData.instagramData.topHashtags[0]?.relatedHashtags.slice(0, 10).map(h => h.hash).join(', ') || 'N/A'}
`;
    }

    return `
Generate a single ${contentType} for ${platform} on ${dayName} based on:

USER PROFILE:
- Niche: ${userOnboarding.niche}
- Goals: ${userOnboarding.goals?.join(', ') || 'Not specified'}
- Brand Voice: ${userOnboarding.brandVoice || 'Not specified'}

${platformInsights}

CONTENT TYPE: ${contentType.toUpperCase()}
- ${contentType === 'post' ? 'Static content with detailed caption' : 'Short-form video content with engaging hook'}

Respond with JSON:
{
  "title": "Engaging title here",
  "hook": "Attention-grabbing hook here",
  "caption": "Full caption with personality and call-to-action",
  "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
  "contentPillar": "Educational"
}

Make it unique, engaging, and optimized for ${platform} ${contentType}.
`;
  }

  private calculateCompletionPercentageFromItems(items: PostItem[]): number {
    if (items.length === 0) return 0;
    const completedItems = items.filter(item => item.isCompleted).length;
    return Math.round((completedItems / items.length) * 100);
  }

  private getDayNameFromDate(dateString: string): string {
    const date = new Date(dateString);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[date.getDay()];
  }

  private getWeekStartFromDate(dateString: string): string {
    const date = new Date(dateString);
    const dayOfWeek = date.getDay();
    const diff = date.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    const weekStart = new Date(date.setDate(diff));
    return weekStart.toISOString().split('T')[0];
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9);
  }

  async getWeeklyPlan(userId: string, weekId: string): Promise<WeeklyPlanDto> {
    const userPosts = await this.userPostsModel.findOne({
      userId: new Types.ObjectId(userId),
      weekId: weekId
    });

    if (!userPosts) {
      throw new NotFoundException('Weekly plan not found');
    }

    const allItems = [...userPosts.posts, ...userPosts.reels];
    const completionPercentage = this.calculateCompletionPercentageFromItems(allItems);
    const startDate = this.getWeekStartFromWeekId(weekId);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 6);

    const postsStats = {
      total: userPosts.posts.length,
      completed: userPosts.posts.filter(post => post.isCompleted).length,
      percentage: this.calculateCompletionPercentageFromItems(userPosts.posts)
    };

    const reelsStats = {
      total: userPosts.reels.length,
      completed: userPosts.reels.filter(reel => reel.isCompleted).length,
      percentage: this.calculateCompletionPercentageFromItems(userPosts.reels)
    };

    return {
      weekId,
      startDate,
      endDate,
      platform: userPosts.platform,
      completionPercentage,
      postsPublished: allItems.filter(item => item.isCompleted).length,
      totalPosts: allItems.length,
      posts: allItems.map(item => this.mapPostItemToContentPostDto(item, userPosts.platform)),
      postsStats,
      reelsStats,
      createdAt: (userPosts as any).createdAt || new Date(),
      updatedAt: (userPosts as any).updatedAt || new Date()
    };
  }

  async getAllWeeklyPlans(userId: string, weekId?: string): Promise<WeeklyPlanDto[]> {
    const targetWeekId = weekId || this.getCurrentWeekId();

    // Get all posts for the week, grouped by platform
    const posts = await this.contentPostModel.find({
      userId: new Types.ObjectId(userId),
      weekId: targetWeekId
    }).sort({ platform: 1, scheduledDate: 1 });

    if (posts.length === 0) {
      return [];
    }

    // Group posts by platform
    const platformGroups = posts.reduce((acc, post) => {
      if (!acc[post.platform]) {
        acc[post.platform] = [];
      }
      acc[post.platform].push(post);
      return acc;
    }, {} as Record<string, ContentPost[]>);

    // Create weekly plan for each platform
    const plans: WeeklyPlanDto[] = [];
    for (const [platform, platformPosts] of Object.entries(platformGroups)) {
      const completionPercentage = this.calculateCompletionPercentage(platformPosts);
      const startDate = this.getWeekStartFromWeekId(targetWeekId);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 6);

      // For ContentPost model, we don't have separate posts/reels, so we'll create dummy stats
      const postsStats = {
        total: platformPosts.length,
        completed: platformPosts.filter(post => post.isCompleted).length,
        percentage: completionPercentage
      };

      const reelsStats = {
        total: 0,
        completed: 0,
        percentage: 0
      };

      plans.push({
        weekId: targetWeekId,
        startDate,
        endDate,
        platform,
        completionPercentage,
        postsPublished: platformPosts.filter(post => post.isCompleted).length,
        totalPosts: platformPosts.length,
        posts: platformPosts.map(post => this.mapToContentPostDto(post)),
        postsStats,
        reelsStats,
        createdAt: (platformPosts[0] as any).createdAt || new Date(),
        updatedAt: (platformPosts[platformPosts.length - 1] as any).updatedAt || new Date()
      });
    }

    return plans;
  }

  async markPostComplete(postId: string, userId: string): Promise<any> {
    this.logger.log(`Marking post ${postId} as complete for user ${userId}`);

    const userPostsDocuments = await this.userPostsModel.find({
      userId: new Types.ObjectId(userId)
    });

    if (!userPostsDocuments || userPostsDocuments.length === 0) {
      throw new NotFoundException('User posts not found');
    }


    const allPostIds: string[] = [];
    userPostsDocuments.forEach(doc => {
      allPostIds.push(...doc.posts.map(p => p.id));
      allPostIds.push(...doc.reels.map(r => r.id));
    });

    let postFound = false;
    let updatedPost: PostItem | null = null;
    let targetDocument: any = null;

    // Search through all documents (all platforms)
    for (const userPosts of userPostsDocuments) {
      this.logger.log(`Searching in ${userPosts.platform} document`);

      // Check in posts array
      for (let i = 0; i < userPosts.posts.length; i++) {
        if (userPosts.posts[i].id === postId) {
          this.logger.log(`Found post in ${userPosts.platform} posts array at index ${i}, updating isCompleted to true`);
          userPosts.posts[i].isCompleted = true;
          userPosts.posts[i].updatedAt = new Date();
          updatedPost = userPosts.posts[i];
          postFound = true;
          targetDocument = userPosts;
          // Mark the posts array as modified
          userPosts.markModified('posts');
          break;
        }
      }

      // Check in reels array if not found in posts
      if (!postFound) {
        for (let i = 0; i < userPosts.reels.length; i++) {
          if (userPosts.reels[i].id === postId) {
            this.logger.log(`Found post in ${userPosts.platform} reels array at index ${i}, updating isCompleted to true`);
            userPosts.reels[i].isCompleted = true;
            userPosts.reels[i].updatedAt = new Date();
            updatedPost = userPosts.reels[i];
            postFound = true;
            targetDocument = userPosts;
            // Mark the reels array as modified
            userPosts.markModified('reels');
            break;
          }
        }
      }

      // If found, break out of the document loop
      if (postFound) {
        break;
      }
    }

    if (!postFound || !updatedPost) {
      this.logger.error(`Post with id ${postId} not found for user ${userId}`);
      this.logger.error(`Available post IDs: ${allPostIds.join(', ')}`);
      throw new NotFoundException(`Post with id ${postId} not found. Available IDs: ${allPostIds.join(', ')}`);
    }

    // Recalculate completion percentages for the target document
    const postsCompletionPercentage = this.calculateCompletionPercentageFromItems(targetDocument.posts);
    const reelsCompletionPercentage = this.calculateCompletionPercentageFromItems(targetDocument.reels);
    const overallCompletionPercentage = this.calculateCompletionPercentageFromItems([...targetDocument.posts, ...targetDocument.reels]);

    this.logger.log(`Before update - completionPercentage: ${targetDocument.completionPercentage}`);
    this.logger.log(`Calculated - Posts: ${postsCompletionPercentage}%, Reels: ${reelsCompletionPercentage}%, Overall: ${overallCompletionPercentage}%`);

    targetDocument.completionPercentage = overallCompletionPercentage;
    targetDocument.postsPublished = [...targetDocument.posts, ...targetDocument.reels].filter(item => item.isCompleted).length;
    targetDocument.totalPosts = targetDocument.posts.length + targetDocument.reels.length;

    // Mark the document as modified to ensure Mongoose saves it
    targetDocument.markModified('completionPercentage');
    targetDocument.markModified('postsPublished');
    targetDocument.markModified('totalPosts');

    // Save the updated document
    this.logger.log(`Saving updated user posts document with completionPercentage: ${targetDocument.completionPercentage}`);
    await targetDocument.save();
    this.logger.log(`Successfully marked post ${postId} as complete. Posts: ${postsCompletionPercentage}%, Reels: ${reelsCompletionPercentage}%, Overall: ${overallCompletionPercentage}%`);

    return SerializeHttpResponse(updatedPost, HttpStatus.OK, 'Post marked as complete');
  }

  async recalculateCompletionPercentages(userId: string, platform: string): Promise<any> {
    this.logger.log(`Recalculating completion percentages for user ${userId} on platform ${platform}`);

    const userPosts = await this.userPostsModel.findOne({
      userId: new Types.ObjectId(userId),
      platform: platform
    });

    if (!userPosts) {
      throw new NotFoundException('User posts not found');
    }

    // Recalculate completion percentages
    const postsCompletionPercentage = this.calculateCompletionPercentageFromItems(userPosts.posts);
    const reelsCompletionPercentage = this.calculateCompletionPercentageFromItems(userPosts.reels);
    const overallCompletionPercentage = this.calculateCompletionPercentageFromItems([...userPosts.posts, ...userPosts.reels]);

    this.logger.log(`Current completionPercentage: ${userPosts.completionPercentage}`);
    this.logger.log(`Recalculated - Posts: ${postsCompletionPercentage}%, Reels: ${reelsCompletionPercentage}%, Overall: ${overallCompletionPercentage}%`);

    userPosts.completionPercentage = overallCompletionPercentage;
    userPosts.postsPublished = [...userPosts.posts, ...userPosts.reels].filter(item => item.isCompleted).length;
    userPosts.totalPosts = userPosts.posts.length + userPosts.reels.length;

    // Mark the document as modified
    userPosts.markModified('completionPercentage');
    userPosts.markModified('postsPublished');
    userPosts.markModified('totalPosts');

    // Save the updated document
    await userPosts.save();
    this.logger.log(`Successfully recalculated completion percentages. New completionPercentage: ${userPosts.completionPercentage}`);

    return {
      platform,
      weekId: userPosts.weekId,
      posts: {
        total: userPosts.posts.length,
        completed: userPosts.posts.filter(post => post.isCompleted).length,
        percentage: postsCompletionPercentage
      },
      reels: {
        total: userPosts.reels.length,
        completed: userPosts.reels.filter(reel => reel.isCompleted).length,
        percentage: reelsCompletionPercentage
      },
      overall: {
        total: userPosts.posts.length + userPosts.reels.length,
        completed: [...userPosts.posts, ...userPosts.reels].filter(item => item.isCompleted).length,
        percentage: overallCompletionPercentage
      }
    };
  }

  async getCompletionStats(userId: string, platform: string): Promise<any> {
    this.logger.log(`Getting completion stats for user ${userId} on platform ${platform}`);

    const userPosts = await this.userPostsModel.findOne({
      userId: new Types.ObjectId(userId),
      platform: platform
    });

    if (!userPosts) {
      throw new NotFoundException('User posts not found');
    }

    const postsStats = {
      total: userPosts.posts.length,
      completed: userPosts.posts.filter(post => post.isCompleted).length,
      percentage: this.calculateCompletionPercentageFromItems(userPosts.posts)
    };

    const reelsStats = {
      total: userPosts.reels.length,
      completed: userPosts.reels.filter(reel => reel.isCompleted).length,
      percentage: this.calculateCompletionPercentageFromItems(userPosts.reels)
    };

    const overallStats = {
      total: userPosts.posts.length + userPosts.reels.length,
      completed: [...userPosts.posts, ...userPosts.reels].filter(item => item.isCompleted).length,
      percentage: this.calculateCompletionPercentageFromItems([...userPosts.posts, ...userPosts.reels])
    };

    return {
      platform,
      weekId: userPosts.weekId,
      posts: postsStats,
      reels: reelsStats,
      overall: overallStats,
      lastUpdated: (userPosts as any).updatedAt || new Date()
    };
  }

  private buildRegenerationPromptForUserPosts(
    post: PostItem,
    userOnboarding: UserOnboardingDocument,
    regenerateType: string
  ): string {
    return `
Regenerate the following ${post.contentType.toLowerCase()} content for a ${userOnboarding.niche} niche:

CURRENT CONTENT:
- Title: ${post.title}
- Hook: ${post.hook}
- Caption: ${post.caption}
- Hashtags: ${post.hashtags.join(', ')}
- Content Pillar: ${post.contentPillar}

USER PROFILE:
- Niche: ${userOnboarding.niche}
- Brand Voice: ${userOnboarding.brandVoice || 'Professional'}
- Goals: ${userOnboarding.goals?.join(', ') || 'Not specified'}

REGENERATE TYPE: ${regenerateType}

Please regenerate ${regenerateType === 'all' ? 'all content' : `only the ${regenerateType}`} while keeping the same:
- Content type (${post.contentType})
- Content pillar (${post.contentPillar})
- Day and date
- Overall theme and message

Respond with valid JSON in this format:
{
  "title": "New title",
  "hook": "New hook",
  "caption": "New caption",
  "hashtags": ["#hashtag1", "#hashtag2", "#hashtag3"]
}

Make the content fresh, engaging, and aligned with the user's brand voice and niche.
`;
  }

  private applyRegeneratedContentForUserPosts(
    post: PostItem,
    regeneratedData: any,
    regenerateType: string
  ): Partial<PostItem> {
    const updates: Partial<PostItem> = {};

    console.log('Applying regenerated content for type:', regenerateType);
    console.log('Regenerated data:', regeneratedData);

    // If regenerateType is undefined or empty, default to 'all'
    const type = regenerateType || 'all';
    console.log('Using type for updates:', type);

    if (type === 'all' || type === 'title') {
      updates.title = regeneratedData.title;
      console.log('Updated title:', updates.title);
    }
    if (type === 'all' || type === 'hook') {
      updates.hook = regeneratedData.hook;
      console.log('Updated hook:', updates.hook);
    }
    if (type === 'all' || type === 'caption') {
      updates.caption = regeneratedData.caption;
      console.log('Updated caption:', updates.caption);
    }
    if (type === 'all' || type === 'hashtags') {
      updates.hashtags = regeneratedData.hashtags;
      console.log('Updated hashtags:', updates.hashtags);
    }

    console.log('Final updates object:', updates);
    return updates;
  }

  async regeneratePost(
    postId: string,
    userId: string,
  ): Promise<any> {
    this.logger.log(`Regenerating post ${postId} for user ${userId}`);

    // Find ALL user posts documents (across all platforms)
    const userPostsDocuments = await this.userPostsModel.find({
      userId: new Types.ObjectId(userId)
    });

    if (!userPostsDocuments || userPostsDocuments.length === 0) {
      throw new NotFoundException('User posts not found');
    }


    // Find the post across all platform documents
    let postFound = false;
    let updatedPost: PostItem | null = null;
    let postArray: string = '';
    let targetDocument: any = null;

    // Search through all documents (all platforms)
    for (const userPosts of userPostsDocuments) {
      this.logger.log(`Searching for post in ${userPosts.platform} document`);

      // Check in posts array
      for (let i = 0; i < userPosts.posts.length; i++) {
        if (userPosts.posts[i].id === postId) {
          postFound = true;
          postArray = 'posts';
          targetDocument = userPosts;
          break;
        }
      }

      // Check in reels array if not found in posts
      if (!postFound) {
        for (let i = 0; i < userPosts.reels.length; i++) {
          if (userPosts.reels[i].id === postId) {
            postFound = true;
            postArray = 'reels';
            targetDocument = userPosts;
            break;
          }
        }
      }

      // If found, break out of the document loop
      if (postFound) {
        break;
      }
    }

    if (!postFound) {
      // Collect all post IDs from all platforms for better error message
      const allPostIds: string[] = [];
      userPostsDocuments.forEach(doc => {
        allPostIds.push(...doc.posts.map(p => p.id));
        allPostIds.push(...doc.reels.map(r => r.id));
      });
      throw new NotFoundException(`Post with id ${postId} not found. Available IDs: ${allPostIds.join(', ')}`);
    }

    // Get user onboarding data for context
    const userOnboarding = await this.userOnboardingModel.findOne({
      userId: new Types.ObjectId(userId)
    });

    if (!userOnboarding) {
      throw new NotFoundException('User onboarding data not found');
    }

    // Find the post to regenerate
    const postToRegenerate = postArray === 'posts'
      ? targetDocument.posts.find(p => p.id === postId)
      : targetDocument.reels.find(r => r.id === postId);

    if (!postToRegenerate) {
      throw new NotFoundException('Post not found');
    }

    const regenerateType = 'all';

    const regeneratedContent = await this.regeneratePostContentForUserPosts(
      postToRegenerate,
      userOnboarding,
      regenerateType
    );

    // Update the post in the array
    if (postArray === 'posts') {
      const postIndex = targetDocument.posts.findIndex(p => p.id === postId);
      console.log('Before update - post:', targetDocument.posts[postIndex]);
      targetDocument.posts[postIndex] = {
        ...targetDocument.posts[postIndex],
        ...regeneratedContent,
        updatedAt: new Date()
      };
      console.log('After update - post:', targetDocument.posts[postIndex]);
      targetDocument.markModified('posts');
    } else {
      const reelIndex = targetDocument.reels.findIndex(r => r.id === postId);
      console.log('Before update - reel:', targetDocument.reels[reelIndex]);
      targetDocument.reels[reelIndex] = {
        ...targetDocument.reels[reelIndex],
        ...regeneratedContent,
        updatedAt: new Date()
      };
      console.log('After update - reel:', targetDocument.reels[reelIndex]);
      targetDocument.markModified('reels');
    }

    // Save the updated document
    await targetDocument.save();

    // Return the updated post
    updatedPost = postArray === 'posts'
      ? targetDocument.posts.find(p => p.id === postId)!
      : targetDocument.reels.find(r => r.id === postId)!;

    this.logger.log(`Successfully regenerated post ${postId}`);
    return SerializeHttpResponse(updatedPost, HttpStatus.OK, "Post regenerated successfully");
  }

  private async generatePostsWithAI(
    userOnboarding: UserOnboardingDocument,
    platformData: any,
    generateWeeklyPlanDto: GenerateWeeklyPlanDto
  ): Promise<Partial<ContentPost>[]> {
    const prompt = this.buildPostGenerationPrompt(
      userOnboarding,
      platformData,
      generateWeeklyPlanDto
    );

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "You are an expert social media content creator who generates engaging posts for TikTok and Instagram. Always respond with valid JSON that matches the required structure."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.8,
        max_tokens: 1000,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response from OpenAI');
      }

      // Extract JSON from response (handle markdown code blocks)
      const jsonResponse = this.extractJsonFromResponse(response);
      const postsData = JSON.parse(jsonResponse);
      return this.transformToPosts(postsData, generateWeeklyPlanDto.platform);
    } catch (error) {
      this.logger.error('Error generating posts with AI:', error);
      throw new Error(`Failed to generate posts: ${error.message}`);
    }
  }

  private buildPostGenerationPrompt(
    userOnboarding: UserOnboardingDocument,
    platformData: any,
    generateWeeklyPlanDto: GenerateWeeklyPlanDto
  ): string {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const contentPillars = ['Educational', 'Inspirational', 'Personal Insight', 'Trend-jacking'];

    let platformInsights = '';
    if (generateWeeklyPlanDto.platform === 'TikTok') {
      platformInsights = `
TIKTOK INSIGHTS:
- Top Hashtags: ${platformData.strategyData.topHashtags.slice(0, 10).map(h => h.name).join(', ')}
- Optimal Posting Times: ${platformData.strategyData.optimalPostingTimes.slice(0, 3).map(t => `${t.hour}:00`).join(', ')}
- Average Engagement: ${platformData.summary.avgEngagement}%
- Content Themes: ${platformData.strategyData.contentThemes.map(t => t.theme).join(', ')}
- Viral Score Patterns: ${platformData.strategyData.viralContentPatterns.map(p => p.description).join(', ')}
`;
    } else {
      platformInsights = `
INSTAGRAM INSIGHTS:
- Top Hashtag: ${platformData.summary.topPerformingHashtag}
- Related Hashtags: ${platformData.instagramData.topHashtags?.[0]?.relatedHashtags?.slice(0, 10).map(h => h.hash).join(', ') || 'N/A'}
- Total Posts: ${platformData.instagramData.totalPosts.toLocaleString()}
`;
    }

    return `
Create a weekly content plan for ${generateWeeklyPlanDto.platform} based on the following data:

USER PROFILE:
- Niche: ${userOnboarding.niche}
- Goals: ${userOnboarding.goals?.join(', ') || 'Not specified'}
- Brand Voice: ${userOnboarding.brandVoice || 'Not specified'}
- Posting Frequency: ${userOnboarding.postingFrequency || 'Not specified'}

${platformInsights}

Generate EXACTLY 14 pieces of content for the week (7 Posts + 7 Reels), each with:
- Unique, engaging titles
- Compelling hooks that grab attention
- Detailed captions with personality
- Relevant hashtags (5-10 per post)
- Mix of content pillars: ${contentPillars.join(', ')}
- EXACTLY 7 Posts and 7 Reels (50/50 split)
- Platform-specific optimization

CONTENT TYPE GUIDELINES:
- Posts: Static content, carousels, single images with detailed captions
- Reels: Short-form video content, trending audio, quick tutorials, behind-the-scenes

Respond with JSON in this exact format:
{
  "posts": [
    {
      "day": "Monday",
      "title": "Engaging title here",
      "contentType": "Post",
      "hook": "Attention-grabbing hook here",
      "caption": "Full caption with personality and call-to-action",
      "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
      "contentPillar": "Educational"
    },
    {
      "day": "Tuesday", 
      "title": "Another engaging title",
      "contentType": "Reel",
      "hook": "Quick hook for video content",
      "caption": "Shorter caption for Reel with call-to-action",
      "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
      "contentPillar": "Trend-jacking"
    }
  ]
}

CRITICAL: Generate EXACTLY 14 posts total - 7 with "contentType": "Post" and 7 with "contentType": "Reel"

Make each post unique, engaging, and optimized for ${generateWeeklyPlanDto.platform}. Focus on the ${userOnboarding.niche} niche and incorporate trending elements from the data insights. Ensure a good mix of Posts and Reels throughout the week.
`;
  }

  private transformToPosts(postsData: any, platform: string): Partial<ContentPost>[] {
    const startDate = this.getWeekStartDate();

    return postsData.posts.map((post: any, index: number) => ({
      platform,
      day: post.day,
      title: post.title,
      contentType: post.contentType,
      hook: post.hook,
      caption: post.caption,
      hashtags: post.hashtags,
      contentPillar: post.contentPillar,
      scheduledDate: new Date(startDate.getTime() + index * 24 * 60 * 60 * 1000),
      isCompleted: false,
      engagementScore: 0
    }));
  }

  private async savePostsToDatabase(
    userId: string,
    posts: Partial<ContentPost>[],
    weekId: string,
    niche: string
  ): Promise<ContentPost[]> {
    const postsToSave = posts.map(post => ({
      ...post,
      userId: new Types.ObjectId(userId),
      weekId: weekId,
      niche: niche
    }));

    return await this.contentPostModel.insertMany(postsToSave) as ContentPost[];
  }

  private async regeneratePostContentForUserPosts(
    post: PostItem,
    userOnboarding: UserOnboardingDocument,
    regenerateType: string
  ): Promise<Partial<PostItem>> {
    const prompt = this.buildRegenerationPromptForUserPosts(post, userOnboarding, regenerateType);

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4.1",
        messages: [
          {
            role: "system",
            content: "You are an expert social media content creator. Generate fresh, engaging content that matches the user's brand voice and niche."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.8,
        max_tokens: 1000,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response from OpenAI');
      }

      // Extract JSON from response (handle markdown code blocks)
      const jsonResponse = this.extractJsonFromResponse(response);
      const regeneratedData = JSON.parse(jsonResponse);
      console.log(regeneratedData, "regeneratedData=====>");
      return this.applyRegeneratedContentForUserPosts(post, regeneratedData, regenerateType);
    } catch (error) {
      this.logger.error('Error regenerating post content:', error);
      throw new Error(`Failed to regenerate post: ${error.message}`);
    }
  }

  private async regeneratePostContent(
    post: ContentPost,
    userOnboarding: UserOnboardingDocument,
    regenerateType: string
  ): Promise<Partial<ContentPost>> {
    const prompt = this.buildRegenerationPrompt(post, userOnboarding, regenerateType);

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4.1",
        messages: [
          {
            role: "system",
            content: "You are an expert social media content creator. Generate fresh, engaging content that matches the user's brand voice and niche."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.8,
        max_tokens: 1000,
      });

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('No response from OpenAI');
      }

      // Extract JSON from response (handle markdown code blocks)
      const jsonResponse = this.extractJsonFromResponse(response);
      const regeneratedData = JSON.parse(jsonResponse);
      return this.applyRegeneratedContent(post, regeneratedData, regenerateType);
    } catch (error) {
      this.logger.error('Error regenerating post content:', error);
      throw new Error(`Failed to regenerate post: ${error.message}`);
    }
  }

  private buildRegenerationPrompt(
    post: ContentPost,
    userOnboarding: UserOnboardingDocument,
    regenerateType: string
  ): string {
    return `
Regenerate the ${regenerateType} for this ${post.platform} post:

CURRENT POST:
- Title: ${post.title}
- Hook: ${post.hook}
- Caption: ${post.caption}
- Hashtags: ${post.hashtags.join(', ')}
- Content Pillar: ${post.contentPillar}

USER CONTEXT:
- Niche: ${userOnboarding.niche}
- Brand Voice: ${userOnboarding.brandVoice || 'Friendly'}
- Goals: ${userOnboarding.goals?.join(', ') || 'Not specified'}

Generate a fresh ${regenerateType} that:
- Matches the user's brand voice
- Is optimized for ${post.platform}
- Fits the ${post.contentPillar} content pillar
- Is engaging and authentic

Respond with JSON:
{
  "hook": "new hook here",
  "caption": "new caption here", 
  "hashtags": ["new", "hashtags", "here"]
}

Only include the fields you're regenerating.
`;
  }

  private applyRegeneratedContent(
    post: ContentPost,
    regeneratedData: any,
    regenerateType: string
  ): Partial<ContentPost> {
    const updates: Partial<ContentPost> = {};

    if (regenerateType === 'all' || regenerateType === 'hook') {
      updates.hook = regeneratedData.hook;
    }
    if (regenerateType === 'all' || regenerateType === 'caption') {
      updates.caption = regeneratedData.caption;
    }
    if (regenerateType === 'all' || regenerateType === 'hashtags') {
      updates.hashtags = regeneratedData.hashtags;
    }

    return updates;
  }

  private calculateCompletionPercentage(posts: ContentPost[]): number {
    if (posts.length === 0) return 0;
    const completedPosts = posts.filter(post => post.isCompleted).length;
    return Math.round((completedPosts / posts.length) * 100);
  }

  private getWeekStartDate(): Date {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    return new Date(now.setDate(diff));
  }

  private getCurrentWeekId(): string {
    const weekStart = this.getWeekStartDate();
    return this.generateWeekId(weekStart);
  }

  private getWeekStartFromWeekId(weekId: string): Date {
    return new Date(weekId);
  }

  private generateWeekId(startDate: Date): string {
    return startDate.toISOString().split('T')[0];
  }

  private mapToContentPostDto(post: ContentPost): ContentPostDto {
    return {
      id: (post as any)._id.toString(),
      platform: post.platform,
      day: post.day,
      title: post.title,
      contentType: post.contentType,
      hook: post.hook,
      caption: post.caption,
      hashtags: post.hashtags,
      isCompleted: post.isCompleted,
      scheduledDate: post.scheduledDate,
      createdAt: (post as any).createdAt || new Date(),
      updatedAt: (post as any).updatedAt || new Date()
    };
  }

  async getPostsByPlatform(userId: string, platform: string): Promise<any> {


    try {
      const currentWeekId = this.getCurrentWeekId();

      const userPosts = await this.userPostsModel.findOne({
        userId: new Types.ObjectId(userId),
        platform: platform === "TikTok" ? "TikTok" : "Instagram",
        weekId: currentWeekId
      });

      console.log('Query result:', userPosts ? 'FOUND' : 'NOT FOUND');
      if (userPosts) {
        console.log('Found record ID:', userPosts._id);
      }
      console.log('=== END DEBUG ===');

      if (!userPosts) {
        return SerializeHttpResponse({
          platform: platform,
          weekId: currentWeekId,
          posts: [],
          reels: [],
          totalPosts: 0,
          completionPercentage: 0,
          postsPublished: 0,
        },
          HttpStatus.OK,
          'No posts found for this platform and week');
      }

      // Recalculate completion percentages to ensure they're up to date
      const postsCompletionPercentage = this.calculateCompletionPercentageFromItems(userPosts.posts);
      const reelsCompletionPercentage = this.calculateCompletionPercentageFromItems(userPosts.reels);
      const overallCompletionPercentage = this.calculateCompletionPercentageFromItems([...userPosts.posts, ...userPosts.reels]);

      const postsPublished = [...userPosts.posts, ...userPosts.reels].filter(item => item.isCompleted).length;
      const totalPosts = userPosts.posts.length + userPosts.reels.length;

      // Update the document with recalculated values
      userPosts.completionPercentage = overallCompletionPercentage;
      userPosts.postsPublished = postsPublished;
      userPosts.totalPosts = totalPosts;

      // Mark as modified and save
      userPosts.markModified('completionPercentage');
      userPosts.markModified('postsPublished');
      userPosts.markModified('totalPosts');
      await userPosts.save();

      this.logger.log(`Recalculated completion for ${platform || "TikTok"}: Posts ${postsCompletionPercentage}%, Reels ${reelsCompletionPercentage}%, Overall ${overallCompletionPercentage}%`);

      return SerializeHttpResponse(
        userPosts.toObject(),
        HttpStatus.OK,
        'Posts retrieved successfully'
      );


    } catch (error) {
      throw new Error(`Failed to get posts for platform ${platform}: ${error.message}`);
    }
  }

  async getPublicationProgress(userId: string): Promise<any> {
    try {
      this.logger.log(`Getting publication progress for user ${userId} across all platforms`);

      // Get content plans for both platforms
      const [tiktokPosts, instagramPosts] = await Promise.all([
        this.userPostsModel.findOne({
          userId: new Types.ObjectId(userId),
          platform: 'TikTok'
        }),
        this.userPostsModel.findOne({
          userId: new Types.ObjectId(userId),
          platform: 'Instagram'
        })
      ]);

      // Initialize combined data
      let totalContent = 0;
      let totalCompleted = 0;
      let totalPosts = 0;
      let totalReels = 0;
      let postsCompleted = 0;
      let reelsCompleted = 0;
      let platforms: any[] = [];

      // Process TikTok data
      if (tiktokPosts) {
        const tiktokPostsCompleted = tiktokPosts.posts.filter(post => post.isCompleted).length;
        const tiktokReelsCompleted = tiktokPosts.reels.filter(reel => reel.isCompleted).length;

        totalContent += tiktokPosts.posts.length + tiktokPosts.reels.length;
        totalCompleted += tiktokPostsCompleted + tiktokReelsCompleted;
        totalPosts += tiktokPosts.posts.length;
        totalReels += tiktokPosts.reels.length;
        postsCompleted += tiktokPostsCompleted;
        reelsCompleted += tiktokReelsCompleted;

        // Add platform info
        platforms.push({
          platform: 'TikTok',
          weekId: tiktokPosts.weekId,
          postsCompleted: tiktokPostsCompleted,
          totalPosts: tiktokPosts.posts.length,
          reelsCompleted: tiktokReelsCompleted,
          totalReels: tiktokPosts.reels.length,
          completionPercentage: tiktokPosts.posts.length + tiktokPosts.reels.length > 0
            ? Math.round(((tiktokPostsCompleted + tiktokReelsCompleted) / (tiktokPosts.posts.length + tiktokPosts.reels.length)) * 100)
            : 0
        });
      }

      // Process Instagram data
      if (instagramPosts) {
        const instagramPostsCompleted = instagramPosts.posts.filter(post => post.isCompleted).length;
        const instagramReelsCompleted = instagramPosts.reels.filter(reel => reel.isCompleted).length;

        totalContent += instagramPosts.posts.length + instagramPosts.reels.length;
        totalCompleted += instagramPostsCompleted + instagramReelsCompleted;
        totalPosts += instagramPosts.posts.length;
        totalReels += instagramPosts.reels.length;
        postsCompleted += instagramPostsCompleted;
        reelsCompleted += instagramReelsCompleted;

        // Add platform info
        platforms.push({
          platform: 'Instagram',
          weekId: instagramPosts.weekId,
          postsCompleted: instagramPostsCompleted,
          totalPosts: instagramPosts.posts.length,
          reelsCompleted: instagramReelsCompleted,
          totalReels: instagramPosts.reels.length,
          completionPercentage: instagramPosts.posts.length + instagramPosts.reels.length > 0
            ? Math.round(((instagramPostsCompleted + instagramReelsCompleted) / (instagramPosts.posts.length + instagramPosts.reels.length)) * 100)
            : 0
        });
      }

      const overallCompletionPercentage = totalContent > 0 ? Math.round((totalCompleted / totalContent) * 100) : 0;

      const response = {
        overall: {
          totalContent: totalContent,
          completedContent: totalCompleted,
          completionPercentage: overallCompletionPercentage,
          postsCompleted: postsCompleted,
          totalPosts: totalPosts,
          reelsCompleted: reelsCompleted,
          totalReels: totalReels
        },
        platforms: platforms,
        lastUpdated: new Date()
      };
      return SerializeHttpResponse(response, HttpStatus.OK, 'Publication progress retrieved successfully');

    } catch (error) {
      this.logger.error(`Error getting publication progress: ${error.message}`);
      throw new Error(`Failed to get publication progress: ${error.message}`);
    }
  }

  /**
   * Scrape and store niche data in database (to avoid expensive Apify calls)
   */
  async scrapeAndStoreNicheData(niche: string): Promise<any> {
    try {
      this.logger.log(`Starting niche data scraping for: ${niche}`);

      // Check if niche data already exists
      const existingNicheData = await this.nicheDataModel.findOne({ niche });
      if (existingNicheData) {
        this.logger.log(`Niche data already exists for: ${niche}. Updating existing data...`);
        this.logger.log(`Previous update: ${existingNicheData.lastUpdated}`);
      } else {
        this.logger.log(`Creating new niche data for: ${niche}`);
      }

      // Scrape TikTok data
      this.logger.log(`Scraping TikTok data for niche: ${niche}`);
      const tiktokData = await this.dataScrapingService.scrapeAndProcessTikTokData({
        niche,
        searchQueries: [niche.toLowerCase()],
        hashtags: [],
        resultsPerPage: 20
      });

      // Scrape Instagram data
      this.logger.log(`Scraping Instagram data for niche: ${niche}`);
      const instagramData = await this.scrapeInstagramDataForNiche(niche);

      // Prepare data for storage
      const nicheDataPayload = {
        niche,
        tiktokData: {
          processedData: tiktokData.processedData,
          strategyData: tiktokData.strategyData,
          summary: tiktokData.summary,
          topHashtags: tiktokData.processedData.flatMap(post => post.hashtags || [])
        },
        instagramData: {
          instagramData: instagramData.instagramData,
          summary: instagramData.summary
        },
        lastUpdated: new Date(),
        isActive: true
      };

      // Save or update niche data
      const savedNicheData = await this.nicheDataModel.findOneAndUpdate(
        { niche },
        nicheDataPayload,
        { upsert: true, new: true }
      );

      const isUpdate = !!existingNicheData;
      this.logger.log(`Successfully ${isUpdate ? 'updated' : 'created'} niche data for: ${niche}`);

      return SerializeHttpResponse(
        {
          niche: savedNicheData.niche,
          tiktokPostsCount: tiktokData.processedData.length,
          instagramHashtagsCount: instagramData.instagramData.topHashtags.length,
          lastUpdated: savedNicheData.lastUpdated,
          isUpdate: isUpdate,
          previousUpdate: existingNicheData?.lastUpdated || null
        },
        HttpStatus.OK,
        `Niche data ${isUpdate ? 'updated' : 'created'} successfully for: ${niche}`
      );

    } catch (error) {
      this.logger.error(`Error scraping niche data for ${niche}:`, error);
      throw new Error(`Failed to scrape niche data for ${niche}: ${error.message}`);
    }
  }

  /**
   * Get stored niche data from database
   */
  async getStoredNicheData(niche: string): Promise<any> {
    try {
      const nicheData = await this.nicheDataModel.findOne({ niche, isActive: true });

      if (!nicheData) {
        throw new NotFoundException(`No stored data found for niche: ${niche}`);
      }

      return {
        niche: nicheData.niche,
        tiktokData: nicheData.tiktokData,
        instagramData: nicheData.instagramData,
        lastUpdated: nicheData.lastUpdated
      };
    } catch (error) {
      this.logger.error(`Error getting stored niche data for ${niche}:`, error);
      throw new Error(`Failed to get stored niche data for ${niche}: ${error.message}`);
    }
  }

  /**
   * Get all available niches with stored data
   */
  async getAllStoredNiches(): Promise<any> {
    try {
      const niches = await this.nicheDataModel.find({ isActive: true })
        .select('niche lastUpdated')
        .sort({ lastUpdated: -1 });

      return SerializeHttpResponse(
        niches,
        HttpStatus.OK,
        'Available niches retrieved successfully'
      );
    } catch (error) {
      this.logger.error(`Error getting all stored niches:`, error);
      throw new Error(`Failed to get stored niches: ${error.message}`);
    }
  }

  /**
   * Scrape Instagram data for a specific niche (without requiring user onboarding)
   */
  private async scrapeInstagramDataForNiche(niche: string): Promise<any> {
    try {
      this.logger.log(`Scraping Instagram data for niche: ${niche}`);

      // Create a temporary onboarding-like object for Instagram scraping
      const tempOnboarding = {
        niche: niche,
        goals: []
      };

      // Use the Instagram service directly with the niche
      const rawData = await this.dataScrapingService['instagramService'].scrapeInstagramHashtagData([niche.toLowerCase()]);

      if (rawData.length === 0) {
        throw new Error('No Instagram data found for the given criteria');
      }

      // Process the data
      const instagramData = this.dataScrapingService['instagramService'].processInstagramHashtagData(rawData);

      // Find top performing hashtag
      const topPerformingHashtag = instagramData.topHashtags
        .sort((a, b) => b.postsCount - a.postsCount)[0]?.name || '';

      const summary = {
        niche: niche,
        totalHashtags: instagramData.topHashtags.length,
        topPerformingHashtag,
      };

      this.logger.log(`Successfully processed Instagram data for niche: ${niche}`);

      return {
        instagramData,
        summary,
      };
    } catch (error) {
      this.logger.error(`Error scraping Instagram data for niche ${niche}:`, error);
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

  /**
   * Ensure niche data exists in DB, scrape if needed (for custom niches)
   */
  private async ensureNicheDataExists(niche: string): Promise<void> {
    try {
      this.logger.log(`Checking if niche data exists for: ${niche}`);

      // Check if niche data already exists
      const existingNicheData = await this.nicheDataModel.findOne({ niche, isActive: true });

      if (existingNicheData) {
        this.logger.log(`Niche data already exists for: ${niche}`);
        return;
      }

      // If niche doesn't exist, scrape it
      this.logger.log(`Niche data not found for: ${niche}. Scraping now...`);
      await this.scrapeAndStoreNicheData(niche);
      this.logger.log(`Successfully scraped and stored niche data for: ${niche}`);

    } catch (error) {
      this.logger.error(`Error ensuring niche data exists for ${niche}:`, error);
      // Don't throw error, just log it - we'll use fallback data
      this.logger.warn(`Will use fallback data for niche: ${niche}`);
    }
  }

  private async getStoredNicheDataForPlatform(niche: string, platform: string): Promise<any> {
    try {
      this.logger.log(`Getting stored niche data for ${platform} - ${niche}`);

      await this.ensureNicheDataExists(niche);

      // Get stored niche data from database
      const nicheData = await this.nicheDataModel.findOne({ niche, isActive: true });

      if (!nicheData) {
        this.logger.warn(`No stored data found for niche: ${niche}. Using fallback data.`);
        // Return empty data structure to prevent errors
        return this.getFallbackPlatformData(platform, niche);
      }

      if (platform === 'TikTok') {
        return {
          processedData: nicheData.tiktokData.processedData,
          strategyData: nicheData.tiktokData.strategyData,
          summary: nicheData.tiktokData.summary,
          topHashtags: nicheData.tiktokData.topHashtags
        };
      } else if (platform === 'Instagram') {
        return {
          instagramData: nicheData.instagramData.instagramData,
          summary: nicheData.instagramData.summary
        };
      } else {
        throw new Error(`Unsupported platform: ${platform}`);
      }
    } catch (error) {
      this.logger.error(`Error getting stored niche data for ${platform} - ${niche}:`, error);
      // Return fallback data to prevent complete failure
      return this.getFallbackPlatformData(platform, niche);
    }
  }

  /**
   * Get fallback data when stored niche data is not available
   */
  private getFallbackPlatformData(platform: string, niche: string): any {
    this.logger.log(`Using fallback data for ${platform} - ${niche}`);

    if (platform === 'TikTok') {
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
          niche: niche
        },
        topHashtags: []
      };
    } else if (platform === 'Instagram') {
      return {
        instagramData: {
          topHashtags: [],
          totalPosts: 0,
          avgPostsPerDay: 0
        },
        summary: {
          niche: niche,
          totalHashtags: 0,
          topPerformingHashtag: ''
        }
      };
    }
  }

  /**
   * Scrape all niches one by one automatically (force update all)
   */
  async scrapeAllNiches(): Promise<any> {
    try {
      this.logger.log('🚀 Starting to scrape ALL niches (force update)...');

      // Get all niche values from the enum
      const allNiches = Object.values(NICHE);
      const results: any[] = [];
      let successCount = 0;
      let errorCount = 0;

      for (const niche of allNiches) {
        try {
          this.logger.log(`📊 Scraping niche: ${niche}`);

          // Check if niche data already exists
          const existingNicheData = await this.nicheDataModel.findOne({ niche });
          const isUpdate = !!existingNicheData;

          if (isUpdate) {
            this.logger.log(`🔄 Force updating existing niche: ${niche}`);
          } else {
            this.logger.log(`🆕 Creating new niche: ${niche}`);
          }

          // Scrape the niche data (this will update existing or create new)
          const result = await this.scrapeAndStoreNicheData(niche);

          if (result.success) {
            successCount++;
            this.logger.log(`✅ Successfully ${isUpdate ? 'UPDATED' : 'CREATED'} ${niche}`);

            results.push({
              niche,
              status: 'success',
              isUpdate,
              tiktokPostsCount: result.data.tiktokPostsCount,
              instagramHashtagsCount: result.data.instagramHashtagsCount,
              lastUpdated: result.data.lastUpdated,
              previousUpdate: result.data.previousUpdate
            });
          } else {
            errorCount++;
            this.logger.log(`❌ Failed to scrape ${niche}: ${result.message}`);

            results.push({
              niche,
              status: 'error',
              error: result.message
            });
          }

          // Wait 3 seconds between requests to be more conservative with new API key
          await new Promise(resolve => setTimeout(resolve, 3000));

        } catch (error) {
          errorCount++;
          this.logger.error(`❌ Error scraping ${niche}:`, error.message);

          results.push({
            niche,
            status: 'error',
            error: error.message
          });
        }
      }

      this.logger.log(`🎉 Finished scraping ALL niches! Success: ${successCount}, Errors: ${errorCount}`);

      // Get final list of stored niches
      const storedNiches = await this.nicheDataModel.find({ isActive: true })
        .select('niche lastUpdated')
        .sort({ lastUpdated: -1 });

      return SerializeHttpResponse(
        {
          totalNiches: allNiches.length,
          successCount,
          errorCount,
          results,
          storedNiches: storedNiches.map(n => ({
            niche: n.niche,
            lastUpdated: n.lastUpdated
          }))
        },
        HttpStatus.OK,
        `ALL niches scraping completed! Success: ${successCount}, Errors: ${errorCount}`
      );

    } catch (error) {
      this.logger.error(`Error in scrapeAllNiches:`, error);
      throw new Error(`Failed to scrape all niches: ${error.message}`);
    }
  }

  /**
   * Scrape only remaining niches (skip already scraped ones)
   */
  async scrapeRemainingNiches(): Promise<any> {
    try {
      this.logger.log('🔍 Checking for remaining niches to scrape...');

      // Get all niche values from the enum
      const allNiches = Object.values(NICHE);

      // Get already scraped niches
      const scrapedNiches = await this.nicheDataModel.find({ isActive: true })
        .select('niche')
        .lean();

      const scrapedNicheNames = scrapedNiches.map(n => n.niche);
      const remainingNiches = allNiches.filter(niche => !scrapedNicheNames.includes(niche));

      this.logger.log(`📊 Found ${remainingNiches.length} remaining niches to scrape: ${remainingNiches.join(', ')}`);

      if (remainingNiches.length === 0) {
        return SerializeHttpResponse(
          {
            totalNiches: allNiches.length,
            scrapedNiches: scrapedNicheNames.length,
            remainingNiches: 0,
            message: 'All niches already scraped!'
          },
          HttpStatus.OK,
          'All niches already scraped!'
        );
      }

      // Scrape remaining niches
      const results: any[] = [];
      let successCount = 0;
      let errorCount = 0;

      for (const niche of remainingNiches) {
        try {
          this.logger.log(`📊 Scraping remaining niche: ${niche}`);

          // Scrape the niche data
          const result = await this.scrapeAndStoreNicheData(niche);

          if (result.success) {
            successCount++;
            this.logger.log(`✅ Successfully created ${niche}`);

            results.push({
              niche,
              status: 'success',
              isUpdate: false,
              tiktokPostsCount: result.data.tiktokPostsCount,
              instagramHashtagsCount: result.data.instagramHashtagsCount,
              lastUpdated: result.data.lastUpdated
            });
          } else {
            errorCount++;
            this.logger.log(`❌ Failed to scrape ${niche}: ${result.message}`);

            results.push({
              niche,
              status: 'error',
              error: result.message
            });
          }

          // Wait 3 seconds between requests to be more conservative with API limits
          await new Promise(resolve => setTimeout(resolve, 3000));

        } catch (error) {
          errorCount++;
          this.logger.error(`❌ Error scraping ${niche}:`, error.message);

          results.push({
            niche,
            status: 'error',
            error: error.message
          });
        }
      }

      this.logger.log(`🎉 Finished scraping remaining niches! Success: ${successCount}, Errors: ${errorCount}`);

      // Get final list of all stored niches
      const allStoredNiches = await this.nicheDataModel.find({ isActive: true })
        .select('niche lastUpdated')
        .sort({ lastUpdated: -1 });

      return SerializeHttpResponse(
        {
          totalNiches: allNiches.length,
          scrapedNiches: scrapedNicheNames.length,
          remainingNiches: remainingNiches.length,
          successCount,
          errorCount,
          results,
          allStoredNiches: allStoredNiches.map(n => ({
            niche: n.niche,
            lastUpdated: n.lastUpdated
          }))
        },
        HttpStatus.OK,
        `Remaining niches scraping completed! Success: ${successCount}, Errors: ${errorCount}`
      );

    } catch (error) {
      this.logger.error(`Error in scrapeRemainingNiches:`, error);
      throw new Error(`Failed to scrape remaining niches: ${error.message}`);
    }
  }

  /**
   * Scrape specific niches provided in the request
   */
  async scrapeSpecificNiches(niches: string[]): Promise<any> {
    try {
      this.logger.log(`🎯 Scraping specific niches: ${niches.join(', ')}`);

      const results: any[] = [];
      let successCount = 0;
      let errorCount = 0;

      for (const niche of niches) {
        try {
          this.logger.log(`📊 Scraping niche: ${niche}`);

          // Check if niche data already exists
          const existingNicheData = await this.nicheDataModel.findOne({ niche });
          const isUpdate = !!existingNicheData;

          // Scrape the niche data
          const result = await this.scrapeAndStoreNicheData(niche);

          if (result.success) {
            successCount++;
            this.logger.log(`✅ Successfully ${isUpdate ? 'updated' : 'created'} ${niche}`);

            results.push({
              niche,
              status: 'success',
              isUpdate,
              tiktokPostsCount: result.data.tiktokPostsCount,
              instagramHashtagsCount: result.data.instagramHashtagsCount,
              lastUpdated: result.data.lastUpdated,
              previousUpdate: result.data.previousUpdate
            });
          } else {
            errorCount++;
            this.logger.log(`❌ Failed to scrape ${niche}: ${result.message}`);

            results.push({
              niche,
              status: 'error',
              error: result.message
            });
          }

          // Wait 3 seconds between requests
          await new Promise(resolve => setTimeout(resolve, 3000));

        } catch (error) {
          errorCount++;
          this.logger.error(`❌ Error scraping ${niche}:`, error.message);

          results.push({
            niche,
            status: 'error',
            error: error.message
          });
        }
      }

      this.logger.log(`🎉 Finished scraping specific niches! Success: ${successCount}, Errors: ${errorCount}`);

      return SerializeHttpResponse(
        {
          requestedNiches: niches.length,
          successCount,
          errorCount,
          results
        },
        HttpStatus.OK,
        `Specific niches scraping completed! Success: ${successCount}, Errors: ${errorCount}`
      );

    } catch (error) {
      this.logger.error(`Error in scrapeSpecificNiches:`, error);
      throw new Error(`Failed to scrape specific niches: ${error.message}`);
    }
  }

  /**
   * Extract JSON from OpenAI response (handles markdown code blocks)
   */
  private extractJsonFromResponse(response: string): string {
    try {
      // First, try to parse as direct JSON
      JSON.parse(response);
      return response;
    } catch {
      // If direct parsing fails, try to extract from markdown code blocks
      const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch && jsonMatch[1]) {
        return jsonMatch[1].trim();
      }

      // If no code blocks found, try to find JSON object/array in the response
      const jsonObjectMatch = response.match(/\{[\s\S]*\}/);
      if (jsonObjectMatch) {
        return jsonObjectMatch[0];
      }

      const jsonArrayMatch = response.match(/\[[\s\S]*\]/);
      if (jsonArrayMatch) {
        return jsonArrayMatch[0];
      }

      // If all else fails, return the original response
      this.logger.warn('Could not extract JSON from response, using original response');
      return response;
    }
  }

}
