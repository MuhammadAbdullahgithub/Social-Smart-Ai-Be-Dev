import { Injectable, Logger } from '@nestjs/common';
import { TikTokRawData, ProcessedTikTokData, StrategyData } from './types/tiktok.types';

@Injectable()
export class DataProcessingService {
  private readonly logger = new Logger(DataProcessingService.name);

 
  filterTopVideosByDate(data: TikTokRawData[], limit: number = 10): TikTokRawData[] {
    return data
      .sort((a, b) => new Date(b.createTimeISO).getTime() - new Date(a.createTimeISO).getTime())
      .slice(0, limit);
  }

 
  processTikTokData(rawData: TikTokRawData[]): ProcessedTikTokData[] {
    this.logger.log(`Processing ${rawData.length} TikTok posts`);

    return rawData.map(post => {
      const engagementRate = this.calculateEngagementRate(post);
      const viralScore = this.calculateViralScore(post);

      return {
        id: post.id,
        text: post.text,
        createTimeISO: post.createTimeISO,
        authorMeta: {
          id: post.authorMeta.id,
          name: post.authorMeta.name,
          nickName: post.authorMeta.nickName,
          verified: post.authorMeta.verified,
          signature: post.authorMeta.signature,
          fans: post.authorMeta.fans,
          heart: post.authorMeta.heart,
          video: post.authorMeta.video,
        },
        metrics: {
          diggCount: post.diggCount,
          shareCount: post.shareCount,
          playCount: post.playCount,
          collectCount: post.collectCount,
          commentCount: post.commentCount,
        },
        hashtags: post.hashtags.map(hashtag => hashtag.name),
        searchQuery: post.searchQuery,
        duration: post.videoMeta.duration,
        dimensions: {
          height: post.videoMeta.height,
          width: post.videoMeta.width,
        },
        engagementRate,
        viralScore,
      };
    });
  }

  /**
   * Calculate engagement rate based on likes, comments, shares vs views
   */
  private calculateEngagementRate(post: TikTokRawData): number {
    const totalEngagement = post.diggCount + post.commentCount + post.shareCount + post.collectCount;
    return post.playCount > 0 ? (totalEngagement / post.playCount) * 100 : 0;
  }

  /**
   * Calculate viral score based on multiple factors
   */
  private calculateViralScore(post: TikTokRawData): number {
    const engagementRate = this.calculateEngagementRate(post);
    const viewScore = Math.log10(post.playCount + 1);
    const likeScore = Math.log10(post.diggCount + 1);
    const shareScore = Math.log10(post.shareCount + 1);
    
    // Weighted score with engagement rate being most important
    return (engagementRate * 0.4) + (viewScore * 0.3) + (likeScore * 0.2) + (shareScore * 0.1);
  }

  /**
   * Generate strategy data from processed TikTok data
   */
  generateStrategyData(processedData: ProcessedTikTokData[]): StrategyData {
    this.logger.log('Generating strategy data from processed TikTok posts');

    const topHashtags = this.extractTopHashtags(processedData);
    const topCreators = this.extractTopCreators(processedData);
    const contentThemes = this.extractContentThemes(processedData);
    const optimalPostingTimes = this.extractOptimalPostingTimes(processedData);
    const viralContentPatterns = this.extractViralContentPatterns(processedData);
    const nicheInsights = this.extractNicheInsights(processedData);

    return {
      topHashtags,
      topCreators,
      contentThemes,
      optimalPostingTimes,
      viralContentPatterns,
      nicheInsights,
    };
  }

  private extractTopHashtags(data: ProcessedTikTokData[]): Array<{ name: string; count: number; avgEngagement: number }> {
    const hashtagMap = new Map<string, { count: number; totalEngagement: number }>();

    data.forEach(post => {
      post.hashtags.forEach(hashtag => {
        const current = hashtagMap.get(hashtag) || { count: 0, totalEngagement: 0 };
        hashtagMap.set(hashtag, {
          count: current.count + 1,
          totalEngagement: current.totalEngagement + post.engagementRate,
        });
      });
    });

    return Array.from(hashtagMap.entries())
      .map(([name, data]) => ({
        name,
        count: data.count,
        avgEngagement: data.totalEngagement / data.count,
      }))
      .sort((a, b) => b.avgEngagement - a.avgEngagement)
      .slice(0, 20);
  }

  private extractTopCreators(data: ProcessedTikTokData[]): Array<{ name: string; nickName: string; verified: boolean; fans: number; avgEngagement: number; postCount: number }> {
    const creatorMap = new Map<string, { 
      name: string; 
      nickName: string; 
      verified: boolean; 
      fans: number; 
      totalEngagement: number; 
      postCount: number 
    }>();

    data.forEach(post => {
      const key = post.authorMeta.id;
      const current = creatorMap.get(key) || {
        name: post.authorMeta.name,
        nickName: post.authorMeta.nickName,
        verified: post.authorMeta.verified,
        fans: post.authorMeta.fans,
        totalEngagement: 0,
        postCount: 0,
      };
      
      creatorMap.set(key, {
        ...current,
        totalEngagement: current.totalEngagement + post.engagementRate,
        postCount: current.postCount + 1,
      });
    });

    return Array.from(creatorMap.values())
      .map(creator => ({
        ...creator,
        avgEngagement: creator.totalEngagement / creator.postCount,
      }))
      .sort((a, b) => b.avgEngagement - a.avgEngagement)
      .slice(0, 10);
  }

  private extractContentThemes(data: ProcessedTikTokData[]): Array<{ theme: string; count: number; avgEngagement: number }> {
    const themeMap = new Map<string, { count: number; totalEngagement: number }>();

    data.forEach(post => {
      // Extract themes from text content
      const themes = this.extractThemesFromText(post.text);
      themes.forEach(theme => {
        const current = themeMap.get(theme) || { count: 0, totalEngagement: 0 };
        themeMap.set(theme, {
          count: current.count + 1,
          totalEngagement: current.totalEngagement + post.engagementRate,
        });
      });
    });

    return Array.from(themeMap.entries())
      .map(([theme, data]) => ({
        theme,
        count: data.count,
        avgEngagement: data.totalEngagement / data.count,
      }))
      .sort((a, b) => b.avgEngagement - a.avgEngagement)
      .slice(0, 15);
  }

  private extractThemesFromText(text: string): string[] {
    const themes: string[] = [];
    const lowerText = text.toLowerCase();

    // Common content themes
    const themeKeywords = {
      'Tutorial': ['how to', 'tutorial', 'guide', 'tips', 'trick'],
      'Behind the Scenes': ['behind', 'bts', 'process', 'making'],
      'Day in the Life': ['day in my life', 'daily', 'routine', 'morning', 'evening'],
      'Transformation': ['before', 'after', 'transformation', 'change', 'glow up'],
      'Reaction': ['reaction', 'reacting', 'first time', 'trying'],
      'Challenge': ['challenge', 'dare', 'try not to', 'impossible'],
      'Trending': ['trending', 'viral', 'fyp', 'popular'],
      'Educational': ['learn', 'fact', 'knowledge', 'explain', 'why'],
      'Entertainment': ['funny', 'comedy', 'joke', 'meme', 'laugh'],
      'Lifestyle': ['lifestyle', 'aesthetic', 'vibe', 'mood'],
    };

    Object.entries(themeKeywords).forEach(([theme, keywords]) => {
      if (keywords.some(keyword => lowerText.includes(keyword))) {
        themes.push(theme);
      }
    });

    return themes;
  }

  private extractOptimalPostingTimes(data: ProcessedTikTokData[]): Array<{ hour: number; avgEngagement: number }> {
    const hourMap = new Map<number, { count: number; totalEngagement: number }>();

    data.forEach(post => {
      const hour = new Date(post.createTimeISO).getHours();
      const current = hourMap.get(hour) || { count: 0, totalEngagement: 0 };
      hourMap.set(hour, {
        count: current.count + 1,
        totalEngagement: current.totalEngagement + post.engagementRate,
      });
    });

    return Array.from(hourMap.entries())
      .map(([hour, data]) => ({
        hour,
        avgEngagement: data.totalEngagement / data.count,
      }))
      .sort((a, b) => b.avgEngagement - a.avgEngagement)
      .slice(0, 5);
  }

  private extractViralContentPatterns(data: ProcessedTikTokData[]): Array<{ pattern: string; description: string; avgEngagement: number }> {
    const patterns: Array<{ pattern: string; description: string; avgEngagement: number }> = [];

    // Analyze high-performing content
    const highPerforming = data
      .filter(post => post.viralScore > 50)
      .sort((a, b) => b.viralScore - a.viralScore)
      .slice(0, 10);

    // Pattern 1: Duration analysis
    const avgDuration = highPerforming.reduce((sum, post) => sum + post.duration, 0) / highPerforming.length;
    patterns.push({
      pattern: 'Optimal Duration',
      description: `Viral content averages ${Math.round(avgDuration)} seconds`,
      avgEngagement: highPerforming.reduce((sum, post) => sum + post.engagementRate, 0) / highPerforming.length,
    });

    // Pattern 2: Hashtag count
    const avgHashtags = highPerforming.reduce((sum, post) => sum + post.hashtags.length, 0) / highPerforming.length;
    patterns.push({
      pattern: 'Hashtag Strategy',
      description: `Top content uses ${Math.round(avgHashtags)} hashtags on average`,
      avgEngagement: highPerforming.reduce((sum, post) => sum + post.engagementRate, 0) / highPerforming.length,
    });

    // Pattern 3: Aspect ratio
    const aspectRatios = highPerforming.map(post => post.dimensions.width / post.dimensions.height);
    const mostCommonRatio = this.findMostCommonAspectRatio(aspectRatios);
    patterns.push({
      pattern: 'Aspect Ratio',
      description: `Viral content uses ${mostCommonRatio} aspect ratio`,
      avgEngagement: highPerforming.reduce((sum, post) => sum + post.engagementRate, 0) / highPerforming.length,
    });

    return patterns;
  }

  private findMostCommonAspectRatio(ratios: number[]): string {
    if (!ratios || ratios.length === 0) {
      return '9:16'; // Default aspect ratio
    }

    const roundedRatios = ratios.map(ratio => Math.round(ratio * 100) / 100);
    const ratioCounts = new Map<number, number>();
    
    roundedRatios.forEach(ratio => {
      ratioCounts.set(ratio, (ratioCounts.get(ratio) || 0) + 1);
    });

    const entries = Array.from(ratioCounts.entries());
    if (entries.length === 0) {
      return '9:16'; // Default aspect ratio
    }

    const mostCommon = entries
      .sort((a, b) => b[1] - a[1])[0][0];

    return `${mostCommon}:1`;
  }

  private extractNicheInsights(data: ProcessedTikTokData[]): StrategyData['nicheInsights'] {
    const avgDuration = data.reduce((sum, post) => sum + post.duration, 0) / data.length;
    
    const aspectRatios = data.map(post => {
      const ratio = post.dimensions.width / post.dimensions.height;
      return Math.round(ratio * 100) / 100;
    });

    const ratioCounts = new Map<number, number>();
    aspectRatios.forEach(ratio => {
      ratioCounts.set(ratio, (ratioCounts.get(ratio) || 0) + 1);
    });

    const commonAspectRatios = Array.from(ratioCounts.entries())
      .map(([ratio, count]) => ({ ratio: `${ratio}:1`, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    return {
      avgDuration: Math.round(avgDuration),
      commonAspectRatios,
      topMusicGenres: [], // This would require music analysis
    };
  }
}
