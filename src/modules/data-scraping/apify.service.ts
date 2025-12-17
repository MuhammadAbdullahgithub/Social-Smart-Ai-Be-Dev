import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApifyTikTokRequest, TikTokRawData } from './types/tiktok.types';

@Injectable()
export class ApifyService {
  private readonly logger = new Logger(ApifyService.name);
  private readonly apifyApiUrl = 'https://api.apify.com/v2/acts/clockworks~free-tiktok-scraper/run-sync-get-dataset-items';
  private readonly apifyToken: string;

  constructor(private configService: ConfigService) {
    this.apifyToken = this.configService.get<string>('APIFY_API_TOKEN') || 'apify_api_4Ea95Jzm5xgKtGwas1hpdf9tWUhEMw1Rdj7c';
  }

  async scrapeTikTokData(request: ApifyTikTokRequest): Promise<TikTokRawData[]> {
    try {
      this.logger.log('Starting TikTok data scraping with Apify API');
      console.log(request, "request======>")
      console.log(`${this.apifyApiUrl}?token=${this.apifyToken}`, 
        "url==="
      )
      
      const response = await fetch(`${this.apifyApiUrl}?token=${this.apifyToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        throw new Error(`Apify API error: ${response.status} ${response.statusText}`);
      }

      const data: TikTokRawData[] = await response.json();
      this.logger.log(`Successfully scraped ${data.length} TikTok posts`);
      
      return data;
    } catch (error) {
      this.logger.error('Error scraping TikTok data:', error);
      throw new Error(`Failed to scrape TikTok data: ${error.message}`);
    }
  }

  generateSearchQueriesFromNiche(niche: string): string[] {
    const nicheQueries: Record<string, string[]> = {
      'Travel': ['travel', 'nature', 'travelogue', 'wanderlust', 'adventure', 'explore', 'vacation', 'trip'],
      'Fashion': ['fashion', 'style', 'outfit', 'clothing', 'trendy', 'aesthetic', 'ootd', 'fashionista'],
      'Beauty': ['beauty', 'makeup', 'skincare', 'cosmetics', 'glam', 'beauty routine', 'tutorial', 'tips'],
      'Fitness': ['fitness', 'workout', 'gym', 'exercise', 'health', 'training', 'muscle', 'cardio'],
      'Food': ['food', 'cooking', 'recipe', 'delicious', 'cuisine', 'restaurant', 'chef', 'kitchen'],
      'Tech': ['tech', 'technology', 'gadgets', 'innovation', 'software', 'app', 'digital', 'ai'],
      'Education': ['education', 'learning', 'study', 'knowledge', 'tutorial', 'tips', 'how to', 'learn'],
      'Wellness': ['wellness', 'mental health', 'self care', 'mindfulness', 'meditation', 'wellbeing', 'healing'],
      'Lifestyle': ['lifestyle', 'daily life', 'routine', 'home', 'family', 'personal', 'life', 'living'],
    };

    return nicheQueries[niche] || [niche.toLowerCase()];
  }

  generateHashtagsFromNiche(niche: string): string[] {
    const nicheHashtags: Record<string, string[]> = {
      'Travel': ['#travel', '#travelvideo', '#wanderlust', '#adventure', '#explore', '#nature', '#vacation'],
      'Fashion': ['#fashion', '#style', '#outfit', '#ootd', '#fashionista', '#trendy', '#aesthetic'],
      'Beauty': ['#beauty', '#makeup', '#skincare', '#glam', '#beauty routine', '#tutorial', '#cosmetics'],
      'Fitness': ['#fitness', '#workout', '#gym', '#exercise', '#health', '#training', '#muscle'],
      'Food': ['#food', '#cooking', '#recipe', '#delicious', '#cuisine', '#restaurant', '#chef'],
      'Tech': ['#tech', '#technology', '#gadgets', '#innovation', '#software', '#app', '#digital'],
      'Education': ['#education', '#learning', '#study', '#knowledge', '#tutorial', '#tips', '#howto'],
      'Wellness': ['#wellness', '#mentalhealth', '#selfcare', '#mindfulness', '#meditation', '#wellbeing'],
      'Lifestyle': ['#lifestyle', '#dailylife', '#routine', '#home', '#family', '#personal', '#living'],
    };

    return nicheHashtags[niche] || [`#${niche.toLowerCase()}`];
  }

  createApifyRequest(
    niche: string,
    customSearchQueries?: string[],
    customHashtags?: string[],
    resultsPerPage: number = 10,
    oldestPostDate?: string,
    newestPostDate?: string
  ): ApifyTikTokRequest {
    // const hashtags = customHashtags || this.generateHashtagsFromNiche(niche);

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    const defaultOldestDate = oldestPostDate || sevenDaysAgo.toISOString().split('T')[0];
    const defaultNewestDate = newestPostDate || now.toISOString().split('T')[0];

    return {
      excludePinnedPosts: true,
      hashtags: [`#${niche.toLowerCase()}`],
      newestPostDate: defaultNewestDate,
      oldestPostDateUnified: defaultOldestDate,
      profileScrapeSections: ['videos'],
      profileSorting: 'latest',
      resultsPerPage,
      searchQueries: customSearchQueries || [niche.toLowerCase()],
      shouldDownloadCovers: false,
      shouldDownloadSlideshowImages: false,
      shouldDownloadSubtitles: false,
      shouldDownloadVideos: false,
    };
  }
}
