import { ApiProperty } from '@nestjs/swagger';

export class NicheOpportunityDto {
  @ApiProperty({ description: 'Description of the niche opportunity' })
  description: string;
}

export class GoalsDto {
  @ApiProperty({ description: 'Description of the user goals' })
  description: string;
}

export class IdealAudienceDto {
  @ApiProperty({ description: 'Description of the ideal audience' })
  description: string;
}

export class StrategicEdgeDto {
  @ApiProperty({ description: 'Description of the strategic edge' })
  description: string;
}

export class WhyDto {
  @ApiProperty({ description: 'Why this strategy is important' })
  description: string;
}

export class HowDto {
  @ApiProperty({ description: 'How to implement this strategy' })
  description: string;
}

export class WhoDto {
  @ApiProperty({ description: 'Who is the target audience' })
  description: string;
}

export class WhereDto {
  @ApiProperty({ description: 'Where to implement this strategy' })
  description: string;
}

export class ContentPillarDto {
  @ApiProperty({ description: 'Name of the content pillar' })
  name: string;

  @ApiProperty({ description: 'Description of the content pillar' })
  description: string;

  @ApiProperty({ description: 'Icon for the content pillar' })
  icon: string;
}

export class ContentMixDto {
  @ApiProperty({ description: 'Name of the content type' })
  name: string;

  @ApiProperty({ description: 'Description of the content type' })
  description: string;

  @ApiProperty({ description: 'Percentage allocation for this content type' })
  percentage: number;
}

export class OptimizationTipDto {
  @ApiProperty({ description: 'Name of the optimization tip' })
  name: string;

  @ApiProperty({ description: 'Description of the optimization tip' })
  description: string;

  @ApiProperty({ description: 'Icon for the optimization tip' })
  icon: string;
}

export class StrategyBreakdownDto {
  @ApiProperty({ type: NicheOpportunityDto })
  nicheOpportunity: NicheOpportunityDto;

  @ApiProperty({ type: GoalsDto })
  goals: GoalsDto;

  @ApiProperty({ type: IdealAudienceDto })
  idealAudience: IdealAudienceDto;

  @ApiProperty({ type: StrategicEdgeDto })
  strategicEdge: StrategicEdgeDto;

  @ApiProperty({ type: WhyDto })
  why: WhyDto;

  @ApiProperty({ type: HowDto })
  how: HowDto;

  @ApiProperty({ type: WhoDto })
  who: WhoDto;

  @ApiProperty({ type: WhereDto })
  where: WhereDto;
}

export class BtsPersonalDto {
  @ApiProperty({ description: 'BTS & Personal content description' })
  description: string;
}

export class ValueTipsDto {
  @ApiProperty({ description: 'Value Tips content description' })
  description: string;
}

export class TrendyRelatableDto {
  @ApiProperty({ description: 'Trendy/Relatable content description' })
  description: string;
}

export class CommunityDto {
  @ApiProperty({ description: 'Community content description' })
  description: string;
}

export class ContentPillarsDto {
  @ApiProperty({ type: [ContentPillarDto] })
  pillars: ContentPillarDto[];

  @ApiProperty({ type: BtsPersonalDto })
  btsPersonal: BtsPersonalDto;

  @ApiProperty({ type: ValueTipsDto })
  valueTips: ValueTipsDto;

  @ApiProperty({ type: TrendyRelatableDto })
  trendyRelatable: TrendyRelatableDto;

  @ApiProperty({ type: CommunityDto })
  community: CommunityDto;
}

export class ContentMixSectionDto {
  @ApiProperty({ type: [ContentMixDto] })
  mix: ContentMixDto[];
}

export class OptimizationTipsDto {
  @ApiProperty({ type: [OptimizationTipDto] })
  tips: OptimizationTipDto[];
}

export class ConsistentDailyContentDto {
  @ApiProperty({ description: 'Description of consistent daily content strategy' })
  description: string;
}

export class GrowthProjectionDto {
  @ApiProperty({ type: ConsistentDailyContentDto })
  consistentDailyContent: ConsistentDailyContentDto;
}

export class StrategyResponseDto {
  @ApiProperty({ description: 'Strategy breakdown section' })
  strategyBreakdown: StrategyBreakdownDto;

  @ApiProperty({ description: 'Content pillars section' })
  contentPillars: ContentPillarsDto;

  @ApiProperty({ description: 'Content mix section' })
  contentMix: ContentMixSectionDto;

  @ApiProperty({ description: 'Optimization tips section' })
  optimizationTips: OptimizationTipsDto;

  @ApiProperty({ description: 'Growth projection section' })
  growthProjection: GrowthProjectionDto;

  @ApiProperty({ description: 'User niche' })
  niche: string;

  @ApiProperty({ description: 'Selected platforms' })
  platforms: string[];

  @ApiProperty({ description: 'User role (Creator, Aspiring Creator, Business)' })
  userRole: string;

  @ApiProperty({ description: 'Generated at timestamp' })
  generatedAt: Date;

  @ApiProperty({ description: 'User ID for whom strategy was generated' })
  userId: string;
}
