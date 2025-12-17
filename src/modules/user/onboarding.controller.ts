import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { UserService } from './user.service';
import { GetUser } from 'src/decorator/user.decorator';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/guards/jwt-auth.guard';
import { CompleteOnboardingDto, UpdateOnboardingDto } from './dto/onboarding.dto';

@Controller('onboarding')
@ApiTags('Onboarding')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class OnboardingController {
  constructor(private readonly userService: UserService) {}

  @Get('status')
  @ApiOperation({ summary: 'Check if user has completed onboarding' })
  @ApiResponse({ status: 200, description: 'Onboarding status retrieved successfully' })
  getOnboardingStatus(@GetUser('id') userId: string) {
    return this.userService.getOnboardingStatus(userId);
  }

  @Post('complete')
  @ApiOperation({ summary: 'Complete the entire onboarding process' })
  @ApiResponse({ status: 200, description: 'Onboarding completed successfully' })
  completeOnboarding(
    @GetUser('id') userId: string,
    @Body() onboardingData: CompleteOnboardingDto
  ) {
    return this.userService.completeOnboarding(userId, onboardingData);
  }

  @Post('update')
  @ApiOperation({ summary: 'Update onboarding information (partial update)' })
  @ApiResponse({ status: 200, description: 'Onboarding updated successfully' })
  updateOnboarding(
    @GetUser('id') userId: string,
    @Body() updateData: UpdateOnboardingDto
  ) {
    return this.userService.updateOnboarding(userId, updateData);
  }
}
