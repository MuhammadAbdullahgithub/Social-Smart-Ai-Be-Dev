import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface InstagramHashtagData {
  name: string;
  postsCount: number;
  url: string;
  id: string;
  posts: string;
  postsPerDay: string;
  difficulty: string;
  related: Array<{
    hash: string;
    info: string;
  }>;
}

export interface InstagramPostData {
  id: string;
  type: string;
  caption: string;
  hashtags: string[];
  mentions: string[];
  commentsCount: number;
  firstComment: string;
  latestComments: any[];
  dimensionsHeight: number;
  dimensionsWidth: number;
  displayUrl: string;
  images: any[];
  timestamp: string;
  childPosts: any[];
  productType: string;
  isSponsored: boolean;
  locationName?: string;
  locationId?: string;
  ownerFullName: string;
  ownerUsername: string;
  ownerId: string;
  taggedUsers?: any[];
  musicInfo?: any;
}

@Injectable()
export class InstagramService {
  private readonly logger = new Logger(InstagramService.name);
  private readonly instagramApiUrl = 'https://api.apify.com/v2/acts/apify~instagram-hashtag-stats/run-sync-get-dataset-items';
  private readonly apifyToken: string;

  constructor(private configService: ConfigService) {
    this.apifyToken = this.configService.get<string>('APIFY_API_TOKEN') || 'apify_api_4Ea95Jzm5xgKtGwas1hpdf9tWUhEMw1Rdj7c';
  }

  async scrapeInstagramHashtagData(hashtags: string[]): Promise<InstagramHashtagData[]> {
    try {
      this.logger.log('Starting Instagram hashtag data scraping with Apify API');
      
      const requestBody = {
        hashtags: hashtags
      };

      console.log(requestBody, "Instagram request======>");
      console.log(`${this.instagramApiUrl}?token=${this.apifyToken}`, "Instagram url===");

      const response = await fetch(`${this.instagramApiUrl}?token=${this.apifyToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error(`Instagram API error: ${response.status} ${response.statusText}`);
      }

      const data: InstagramHashtagData[] = await response.json();
      this.logger.log(`Successfully scraped ${data.length} Instagram hashtag data`);
      
      return data;
    } catch (error) {
      this.logger.error('Error scraping Instagram data:', error);
      throw new Error(`Failed to scrape Instagram data: ${error.message}`);
    }
  }


  processInstagramHashtagData(rawData: InstagramHashtagData[]): {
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
  } {
    this.logger.log(`Processing ${rawData.length} Instagram hashtag data`);

    const topHashtags = rawData.map(hashtag => ({
      name: hashtag.name,
      postsCount: hashtag.postsCount,
      postsPerDay: hashtag.postsPerDay,
      relatedHashtags: hashtag.related
    }));

    const totalPosts = rawData.reduce((sum, hashtag) => sum + hashtag.postsCount, 0);
    const avgPostsPerDay = rawData.reduce((sum, hashtag) => {
      const postsPerDay = hashtag.postsPerDay ? parseFloat(hashtag.postsPerDay.replace(/[^\d.]/g, '')) : 0;
      return sum + (isNaN(postsPerDay) ? 0 : postsPerDay);
    }, 0) / rawData.length;

    return {
      topHashtags,
      totalPosts,
      avgPostsPerDay: Math.round(avgPostsPerDay * 100) / 100,
    };
  }
}
