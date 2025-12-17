import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { CronService } from './cron.service';
import { ContentPlanService } from '../content-plan/content-plan.service';
import { StrategyService } from '../strategy/strategy.service';
import { UserOnboarding, UserOnboardingDocument } from '../user/user-onboarding.schema';
import { UserPosts, UserPostsDocument } from '../content-plan/user-posts.schema';
import { Strategy, StrategyDocument } from '../content-plan/strategy.schema';
import { POSTING_FREQUENCY } from '../../constants/common.constant';

describe('CronService', () => {
  let service: CronService;
  let mockUserOnboardingModel: any;
  let mockUserPostsModel: any;
  let mockStrategyModel: any;
  let mockContentPlanService: any;
  let mockStrategyService: any;

  beforeEach(async () => {
    mockUserOnboardingModel = {
      find: jest.fn(),
    };

    mockUserPostsModel = {
      deleteMany: jest.fn(),
    };

    mockStrategyModel = {};

    mockContentPlanService = {
      generateWeeklyPlanForAllPlatforms: jest.fn(),
    };

    mockStrategyService = {
      generateStrategy: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CronService,
        {
          provide: getModelToken(UserOnboarding.name),
          useValue: mockUserOnboardingModel,
        },
        {
          provide: getModelToken(UserPosts.name),
          useValue: mockUserPostsModel,
        },
        {
          provide: getModelToken(Strategy.name),
          useValue: mockStrategyModel,
        },
        {
          provide: ContentPlanService,
          useValue: mockContentPlanService,
        },
        {
          provide: StrategyService,
          useValue: mockStrategyService,
        },
      ],
    }).compile();

    service = module.get<CronService>(CronService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('shouldGenerateContent', () => {
    it('should return true for DAILY frequency', () => {
      const result = (service as any).shouldGenerateContent(POSTING_FREQUENCY.DAILY);
      expect(result).toBe(true);
    });

    it('should return true for FLEXIBLE frequency on Monday', () => {
      // Mock Monday
      const originalGetDay = Date.prototype.getDay;
      Date.prototype.getDay = jest.fn(() => 1);
      
      const result = (service as any).shouldGenerateContent(POSTING_FREQUENCY.FLEXIBLE);
      expect(result).toBe(true);
      
      // Restore original method
      Date.prototype.getDay = originalGetDay;
    });

    it('should return false for FLEXIBLE frequency on Tuesday', () => {
      // Mock Tuesday
      const originalGetDay = Date.prototype.getDay;
      Date.prototype.getDay = jest.fn(() => 2);
      
      const result = (service as any).shouldGenerateContent(POSTING_FREQUENCY.FLEXIBLE);
      expect(result).toBe(false);
      
      // Restore original method
      Date.prototype.getDay = originalGetDay;
    });
  });

  describe('getCurrentWeekId', () => {
    it('should return a valid week ID format', () => {
      const weekId = (service as any).getCurrentWeekId();
      expect(weekId).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });
});
