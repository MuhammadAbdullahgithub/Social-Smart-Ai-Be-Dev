import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { StripeService } from './stripe.service';

@Controller('plans')
@ApiTags('Plans')
export class PlansController {
  constructor(private readonly stripeService: StripeService) {}

  @Get()
  @ApiOperation({ summary: 'Get available subscription plans' })
  @ApiResponse({ status: 200, description: 'Plans retrieved successfully' })
  getPlans() {
    return this.stripeService.getPlans();
  }
}
