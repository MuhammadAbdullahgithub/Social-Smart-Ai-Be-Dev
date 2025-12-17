import { IsOptional, IsString, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GenerateStrategyDto {
  @ApiProperty({ 
    description: 'User ID for strategy generation',
    example: '507f1f77bcf86cd799439011'
  })
  @IsString()
  userId: string;

  @ApiProperty({ 
    description: 'Force regeneration of strategy',
    required: false,
    default: false
  })
  @IsOptional()
  @IsString()
  forceRegenerate?: string;
}
