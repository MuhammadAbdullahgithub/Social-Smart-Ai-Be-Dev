import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { CONFIG } from '../../constants/config.constant';
import { UserOnboarding, UserOnboardingDocument } from '../user/user-onboarding.schema';
import { DataScrapingService } from '../data-scraping/data-scraping.service';
import { ContentPlanService } from '../content-plan/content-plan.service';
import { Strategy, StrategyDocument } from '../content-plan/strategy.schema';
import { NicheData, NicheDataDocument } from '../content-plan/niche-data.schema';
import { 
  StrategyResponseDto, 
} from './dto/strategy-response.dto';
import { SerializeHttpResponse, Serialized } from 'src/utils/serializer';

@Injectable()
export class StrategyService {
  private readonly logger = new Logger(StrategyService.name);
  private openai: OpenAI;

  constructor(
    @InjectModel(UserOnboarding.name) private userOnboardingModel: Model<UserOnboardingDocument>,
    @InjectModel(Strategy.name) private strategyModel: Model<StrategyDocument>,
    @InjectModel(NicheData.name) private nicheDataModel: Model<NicheDataDocument>,
    private readonly dataScrapingService: DataScrapingService,
    private readonly contentPlanService: ContentPlanService,
    private readonly configService: ConfigService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>(CONFIG.OPENAI_API_KEY),
    });
  }

  async generateStrategy(userId: string): Promise<Serialized<StrategyResponseDto, HttpStatus.OK>> {
    this.logger.log(`Generating strategy for user: ${userId}`);

    // Get user onboarding data
    const userOnboarding = await this.userOnboardingModel.findOne({ 
      userId: new Types.ObjectId(userId)
    });

    
    if (!userOnboarding) {
      throw new NotFoundException('User onboarding data not found');
    }

    // Get user's selected platforms
    const selectedPlatforms = userOnboarding.platforms || [];
    this.logger.log(`User selected platforms: ${selectedPlatforms.join(', ')}`);

    if (selectedPlatforms.length === 0) {
      throw new NotFoundException('No platforms selected in onboarding');
    }

    // Get stored niche data for selected platforms (no more Apify calls!)
    const platformDataPromises: Promise<{ platform: string; data: any }>[] = [];
    
    if (selectedPlatforms.includes('TikTok')) {
      platformDataPromises.push(
        this.getStoredNicheDataForPlatform(userOnboarding.niche || 'General', 'TikTok').then(data => ({ platform: 'TikTok', data }))
      );
    }
    
    if (selectedPlatforms.includes('Instagram')) {
      platformDataPromises.push(
        this.getStoredNicheDataForPlatform(userOnboarding.niche || 'General', 'Instagram').then(data => ({ platform: 'Instagram', data }))
      );
    }

    const platformDataResults = await Promise.all(platformDataPromises);
    
    // Organize data by platform
    const tiktokData = platformDataResults.find(result => result.platform === 'TikTok')?.data || null;
    const instagramData = platformDataResults.find(result => result.platform === 'Instagram')?.data || null;

    this.logger.log(`Scraped data for platforms: ${platformDataResults.map(r => r.platform).join(', ')}`);

    // Generate strategy using OpenAI
    const strategy = await this.generateStrategyWithAI(
      userOnboarding,
      tiktokData,
      instagramData,
      selectedPlatforms
    );

    // Save strategy to database
    await this.saveStrategy(userId, strategy);

    return SerializeHttpResponse(
      strategy,
      HttpStatus.OK,
      'Strategy generated successfully'
    );
  }

  async getStrategy(userId: string): Promise<Serialized<StrategyResponseDto, HttpStatus.OK>> {
    this.logger.log(`Getting strategy for user: ${userId}`);

    const strategy = await this.strategyModel.findOne({ 
      userId: new Types.ObjectId(userId) 
    });
    
    if (!strategy) {
      throw new NotFoundException('Strategy not found. Please generate a strategy first.');
    }

    return SerializeHttpResponse<StrategyResponseDto, HttpStatus.OK>(
      {
        strategyBreakdown: strategy.strategyBreakdown,
        contentPillars: strategy.contentPillars,
        contentMix: strategy.contentMix,
        optimizationTips: strategy.optimizationTips,
        growthProjection: strategy.growthProjection,
        niche: strategy.niche,
        platforms: strategy.platforms,
        userRole: strategy.userRole || 'Creator',
        generatedAt: (strategy as any).createdAt || new Date(),
        userId: userId
      },
      HttpStatus.OK,
      'Strategy retrieved successfully'
    );

  
  }

  private async generateStrategyWithAI(
    userOnboarding: UserOnboardingDocument,
    tiktokData: any,
    instagramData: any,
    selectedPlatforms: string[]
  ): Promise<StrategyResponseDto> {
    const prompt = this.buildStrategyPrompt(userOnboarding, tiktokData, instagramData, selectedPlatforms);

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
      
      // Parse the JSON response
      const strategyData = JSON.parse(jsonResponse);
      
      // Transform to DTO format
      return this.transformToStrategyResponse(strategyData, userOnboarding.userId.toString(), userOnboarding, selectedPlatforms);
    } catch (error) {
      this.logger.error('Error generating strategy with AI:', error);
      throw new Error(`Failed to generate strategy: ${error.message}`);
    }
  }

  private buildStrategyPrompt(
    userOnboarding: UserOnboardingDocument,
    tiktokData: any,
    instagramData: any,
    selectedPlatforms: string[]
  ): string {
    let platformInsights = '';

    // Add TikTok insights only if TikTok is selected and data is available
    if (selectedPlatforms.includes('TikTok') && tiktokData) {
      platformInsights += `
TIKTOK INSIGHTS:
- Top Hashtags: ${tiktokData.strategyData?.topHashtags?.slice(0, 10).map(h => h.name).join(', ') || 'N/A'}
- Top Creators: ${tiktokData.strategyData?.topCreators?.slice(0, 5).map(c => c.nickName).join(', ') || 'N/A'}
- Average Engagement: ${tiktokData.summary?.avgEngagement || 'N/A'}%
- Optimal Posting Times: ${tiktokData.strategyData?.optimalPostingTimes?.slice(0, 3).map(t => `${t.hour}:00`).join(', ') || 'N/A'}
- Content Themes: ${tiktokData.strategyData?.contentThemes?.map(t => t.theme).join(', ') || 'N/A'}
`;
    }

    // Add Instagram insights only if Instagram is selected and data is available
    if (selectedPlatforms.includes('Instagram') && instagramData) {
      platformInsights += `
INSTAGRAM INSIGHTS:
- Top Hashtag: ${instagramData.summary?.topPerformingHashtag || 'N/A'}
- Total Posts: ${instagramData.instagramData?.totalPosts?.toLocaleString() || 'N/A'}
- Related Hashtags: ${instagramData.instagramData?.topHashtags?.[0]?.relatedHashtags?.slice(0, 10).map(h => h.hash).join(', ') || 'N/A'}
`;
    }

    return `
Create a comprehensive social media strategy based on the following data:

USER PROFILE:
- User Role: ${userOnboarding.userRole || 'Creator'}
- Niche: ${userOnboarding.niche}
- Goals: ${userOnboarding.goals?.join(', ') || 'Not specified'}
- Platforms: ${selectedPlatforms.join(', ')}
- Posting Frequency: ${userOnboarding.postingFrequency || 'Not specified'}
- Brand Voice: ${userOnboarding.brandVoice || 'Not specified'}

${platformInsights}

Please create a strategy with the following structure (respond with valid JSON only):

IMPORTANT: Customize the content based on the user role:

**For Creator/Aspiring Creator roles:**
- Strategy Breakdown: Focus on niche opportunity, personal goals, ideal audience, and strategic edge
- Content Pillars: Educational, Inspirational, Personal Insight, Trend-jacking
- Content Mix: Trending Content (35%), Educational (25%), Personal (20%), Trust-Building (20%)

**For Business role:**
- Strategy Breakdown: Focus on industry opportunity, business objectives, target audience, and strategic edge
- Content Pillars: FAQs & Service Explainers, Testimonials & Case Studies, Behind-the-Scenes, Value Propositions
- Content Mix: Trust-Building (30%), Educational (25%), Promotional (25%), Behind-the-Scenes (20%)

{
  "strategyBreakdown": {
    "nicheOpportunity": {
      "description": "${userOnboarding.userRole === 'Business' ? 'Analyze the industry opportunity and market positioning' : 'Analyze the niche opportunity based on data insights'}"
    },
    "goals": {
      "description": "${userOnboarding.userRole === 'Business' ? 'Align business objectives with content strategy' : 'Align user goals with platform-specific strategies'}"
    },
    "idealAudience": {
      "description": "${userOnboarding.userRole === 'Business' ? 'Define target audience behaviors and motivations' : 'Define the ideal audience based on data analysis'}"
    },
    "strategicEdge": {
      "description": "${userOnboarding.userRole === 'Business' ? 'Identify business differentiators and competitive advantages' : 'Identify the user\'s competitive advantage'}"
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
    "pillars": ${userOnboarding.userRole === 'Business' ? `[
      {
        "name": "FAQs & Service Explainers",
        "description": "Answer common questions and explain your services",
        "icon": "question-circle"
      },
      {
        "name": "Testimonials & Case Studies", 
        "description": "Showcase client success stories and results",
        "icon": "star"
      },
      {
        "name": "Behind-the-Scenes",
        "description": "Show your workflow, team, and daily operations",
        "icon": "camera"
      },
      {
        "name": "Value Propositions",
        "description": "Highlight what problems you solve and your unique value",
        "icon": "target"
      }
    ]` : `[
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
    ]`},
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
    "mix": ${userOnboarding.userRole === 'Business' ? `[
      {
        "name": "Trust-Building",
        "description": "Testimonials, proof of quality, and credibility",
        "percentage": 30
      },
      {
        "name": "Educational",
        "description": "Explainers and how-tos related to your service", 
        "percentage": 25
      },
      {
        "name": "Promotional",
        "description": "Offers, launches, and call-to-actions",
        "percentage": 25
      },
      {
        "name": "Behind-the-Scenes",
        "description": "Workflow, daily operations, and team showcases",
        "percentage": 20
      }
    ]` : `[
      {
        "name": "Trending Content",
        "description": "Leverage viral formats in your niche",
        "percentage": 35
      },
      {
        "name": "Educational",
        "description": "Share valuable tutorials and insights", 
        "percentage": 25
      },
      {
        "name": "Personal",
        "description": "Storytelling, routines, and personal POVs",
        "percentage": 20
      },
      {
        "name": "Trust-Building",
        "description": "Testimonials and proof of expertise",
        "percentage": 20
      }
    ]`}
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

  private transformToStrategyResponse(data: any, userId: string, userOnboarding: UserOnboardingDocument, selectedPlatforms: string[]): StrategyResponseDto {
    return {
      strategyBreakdown: {
        nicheOpportunity: { description: data.strategyBreakdown.nicheOpportunity.description },
        goals: { description: data.strategyBreakdown.goals.description },
        idealAudience: { description: data.strategyBreakdown.idealAudience.description },
        strategicEdge: { description: data.strategyBreakdown.strategicEdge.description },
        why: { description: data.strategyBreakdown.why.description },
        how: { description: data.strategyBreakdown.how.description },
        who: { description: data.strategyBreakdown.who.description },
        where: { description: data.strategyBreakdown.where.description }
      },
      contentPillars: {
        pillars: data.contentPillars.pillars.map((pillar: any) => ({
          name: pillar.name,
          description: pillar.description,
          icon: pillar.icon
        })),
        btsPersonal: { description: data.contentPillars.btsPersonal.description },
        valueTips: { description: data.contentPillars.valueTips.description },
        trendyRelatable: { description: data.contentPillars.trendyRelatable.description },
        community: { description: data.contentPillars.community.description }
      },
      contentMix: {
        mix: data.contentMix.mix.map((mix: any) => ({
          name: mix.name,
          description: mix.description,
          percentage: mix.percentage
        }))
      },
      optimizationTips: {
        tips: data.optimizationTips.tips.map((tip: any) => ({
          name: tip.name,
          description: tip.description,
          icon: tip.icon
        }))
      },
      growthProjection: {
        consistentDailyContent: { description: data.growthProjection.consistentDailyContent.description }
      },
      niche: userOnboarding.niche || 'General',
      platforms: selectedPlatforms,
      userRole: userOnboarding.userRole || 'Creator',
      generatedAt: new Date(),
      userId: userId
    };
  }

  private async saveStrategy(userId: string, strategyData: StrategyResponseDto): Promise<void> {
    try {
      const strategy = {
        userId: new Types.ObjectId(userId),
        strategyBreakdown: strategyData.strategyBreakdown,
        contentPillars: strategyData.contentPillars,
        contentMix: strategyData.contentMix,
        optimizationTips: strategyData.optimizationTips,
        growthProjection: strategyData.growthProjection,
        niche: strategyData.niche,
        platforms: strategyData.platforms,
        userRole: strategyData.userRole
      };

      // Upsert strategy (replace if exists, create if not)
      await this.strategyModel.findOneAndUpdate(
        { userId: new Types.ObjectId(userId) },
        strategy,
        { upsert: true, new: true }
      );

      this.logger.log(`Strategy saved successfully for user: ${userId}`);
    } catch (error) {
      this.logger.error('Error saving strategy:', error);
      throw new Error(`Failed to save strategy: ${error.message}`);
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

      // If niche doesn't exist, scrape it using ContentPlanService
      this.logger.log(`Niche data not found for: ${niche}. Scraping now...`);
      await this.contentPlanService.scrapeAndStoreNicheData(niche);
      this.logger.log(`Successfully scraped and stored niche data for: ${niche}`);
      
    } catch (error) {
      this.logger.error(`Error ensuring niche data exists for ${niche}:`, error);
      this.logger.warn(`Will use fallback data for niche: ${niche}`);
    }
  }

  /**
   * Get stored niche data for a specific platform (replaces Apify scraping)
   */
  private async getStoredNicheDataForPlatform(niche: string, platform: string): Promise<any> {
    try {
      this.logger.log(`Getting stored niche data for ${platform} - ${niche}`);
      
      // First ensure niche data exists (scrape if needed for custom niches)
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
