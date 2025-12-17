import { Controller, Post, Body, UseGuards, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { GetUser } from '../../decorator/user.decorator';
import { StrategyService } from './strategy.service';
import { GenerateStrategyDto } from './dto/generate-strategy.dto';
import { StrategyResponseDto } from './dto/strategy-response.dto';
import { Serialized } from '../../utils/serializer';
import { HttpStatus } from '@nestjs/common';

@ApiTags('Strategy')
@Controller('strategy')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class StrategyController {
  constructor(private readonly strategyService: StrategyService) {}

  @Post('generate')
  async generateStrategy(
    @GetUser('id') userId: string,
  ): Promise<Serialized<StrategyResponseDto, HttpStatus.OK>> {
    return this.strategyService.generateStrategy(userId);
  }

  @Get('regenerate')
  async regenerateStrategy(
    @GetUser('id') userId: string
  ): Promise<Serialized<StrategyResponseDto, HttpStatus.OK>> {
    return this.strategyService.generateStrategy(userId);
  }

  @Get()
  async getStrategy(
    @GetUser('id') userId: string
  ): Promise<Serialized<StrategyResponseDto, HttpStatus.OK>> {
    return this.strategyService.getStrategy(userId);
  }
}
