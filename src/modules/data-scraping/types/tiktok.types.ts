export interface TikTokRawData {
  id: string;
  text: string;
  textLanguage: string;
  createTime: number;
  createTimeISO: string;
  isAd: boolean;
  authorMeta: {
    id: string;
    name: string;
    profileUrl: string;
    nickName: string;
    verified: boolean;
    signature: string;
    bioLink: string | null;
    originalAvatarUrl: string;
    avatar: string;
    privateAccount: boolean;
    following: number;
    friends: number;
    fans: number;
    heart: number;
    video: number;
    digg: number;
  };
  musicMeta: {
    musicName: string;
    musicAuthor: string;
    musicOriginal: boolean;
    playUrl: string;
    coverMediumUrl: string;
    originalCoverMediumUrl: string;
    musicId: string;
  };
  webVideoUrl: string;
  mediaUrls: string[];
  videoMeta: {
    height: number;
    width: number;
    duration: number;
    coverUrl: string;
    originalCoverUrl: string;
    definition: string;
    format: string;
  };
  diggCount: number;
  shareCount: number;
  playCount: number;
  collectCount: number;
  commentCount: number;
  mentions: any[];
  detailedMentions: any[];
  hashtags: Array<{
    id: string;
    name: string;
    title: string;
    cover: string;
  }>;
  effectStickers: any[];
  isSlideshow: boolean;
  isPinned: boolean;
  searchQuery: string;
}

export interface ProcessedTikTokData {
  id: string;
  text: string;
  createTimeISO: string;
  authorMeta: {
    id: string;
    name: string;
    nickName: string;
    verified: boolean;
    signature: string;
    fans: number;
    heart: number;
    video: number;
  };
  metrics: {
    diggCount: number;
    shareCount: number;
    playCount: number;
    collectCount: number;
    commentCount: number;
  };
  hashtags: string[];
  searchQuery: string;
  duration: number;
  dimensions: {
    height: number;
    width: number;
  };
  engagementRate: number;
  viralScore: number;
}

export interface ApifyTikTokRequest {
  excludePinnedPosts: boolean;
  hashtags: string[];
  newestPostDate?: string;
  oldestPostDateUnified?: string;
  profileScrapeSections: string[];
  profileSorting: string;
  resultsPerPage: number;
  searchQueries: string[];
  shouldDownloadCovers: boolean;
  shouldDownloadSlideshowImages: boolean;
  shouldDownloadSubtitles: boolean;
  shouldDownloadVideos: boolean;
}

export interface StrategyData {
  topHashtags: Array<{
    name: string;
    count: number;
    avgEngagement: number;
  }>;
  topCreators: Array<{
    name: string;
    nickName: string;
    verified: boolean;
    fans: number;
    avgEngagement: number;
    postCount: number;
  }>;
  contentThemes: Array<{
    theme: string;
    count: number;
    avgEngagement: number;
  }>;
  optimalPostingTimes: Array<{
    hour: number;
    avgEngagement: number;
  }>;
  viralContentPatterns: Array<{
    pattern: string;
    description: string;
    avgEngagement: number;
  }>;
  nicheInsights: {
    avgDuration: number;
    commonAspectRatios: Array<{
      ratio: string;
      count: number;
    }>;
    topMusicGenres: Array<{
      genre: string;
      count: number;
    }>;
  };
}
