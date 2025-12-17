import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsArray, IsUrl, MaxLength } from 'class-validator';
import { USER_ROLE, NICHE, GOAL, PLATFORM, POSTING_FREQUENCY, BRAND_VOICE } from 'src/constants/common.constant';

// Complete onboarding data
export class CompleteOnboardingDto {
  @ApiProperty({ enum: USER_ROLE })
  @IsEnum(USER_ROLE)
  @IsNotEmpty()
  role: USER_ROLE;

  @ApiProperty({ type: String, description: 'Niche can be from predefined list or custom niche' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  niche: string;


  @ApiProperty({ enum: GOAL, isArray: true })
  @IsArray()
  @IsEnum(GOAL, { each: true })
  @IsNotEmpty()
  goals: GOAL[];

  @ApiProperty({ enum: PLATFORM, isArray: true })
  @IsArray()
  @IsEnum(PLATFORM, { each: true })
  @IsNotEmpty()
  platforms: PLATFORM[];

  @ApiProperty({ enum: POSTING_FREQUENCY })
  @IsEnum(POSTING_FREQUENCY)
  @IsNotEmpty()
  frequency: POSTING_FREQUENCY;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  instagramUrl?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  tiktokUrl?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  websiteUrl?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  locationLink?: string;

  @ApiProperty({ enum: BRAND_VOICE, required: false })
  @IsOptional()
  @IsEnum(BRAND_VOICE)
  brandVoice?: BRAND_VOICE;
}

export class UpdateOnboardingDto {
  @ApiProperty({ type: String, required: false, description: 'Niche can be from predefined list or custom niche' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  niche?: string;

  @ApiProperty({ enum: GOAL, isArray: true, required: false })
  @IsOptional()
  @IsArray()
  @IsEnum(GOAL, { each: true })
  goals?: GOAL[];

  @ApiProperty({ enum: PLATFORM, isArray: true, required: false })
  @IsOptional()
  @IsArray()
  @IsEnum(PLATFORM, { each: true })
  platforms?: PLATFORM[];

  @ApiProperty({ enum: POSTING_FREQUENCY, required: false })
  @IsOptional()
  @IsEnum(POSTING_FREQUENCY)
  frequency?: POSTING_FREQUENCY;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  instagramUrl?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  tiktokUrl?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  websiteUrl?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUrl()
  locationLink?: string;

  @ApiProperty({ enum: BRAND_VOICE, required: false })
  @IsOptional()
  @IsEnum(BRAND_VOICE)
  brandVoice?: BRAND_VOICE;

  @ApiProperty({ enum: USER_ROLE, required: false })
  @IsOptional()
  @IsEnum(USER_ROLE)
  role?: USER_ROLE;
}
