import { Controller, Post, Get, Patch, Body, UseGuards, Req, Headers } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/guards/jwt-auth.guard';
import { GetUser } from 'src/decorator/user.decorator';
import { StripeService } from './stripe.service';
import { CreatePaymentDto, CancelSubscriptionDto } from './dto/subscription.dto';

@Controller('stripe')
@ApiTags('Stripe')
export class StripeController {
  constructor(private readonly stripeService: StripeService) {}

  @Post('create-checkout-session')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  
  createCheckoutSession(
    @GetUser('id') userId: string,
    @Body() createPaymentDto: CreatePaymentDto
  ) {
    return this.stripeService.createCheckoutSession(userId, createPaymentDto);
  }


  @Get('subscription')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getSubscription(@GetUser('id') userId: string) {
    return this.stripeService.getSubscription(userId);
  }

  @Patch('cancel-subscription')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
 
  cancelSubscription(
    @GetUser('id') userId: string,
    @Body() cancelSubscriptionDto: CancelSubscriptionDto
  ) {
    return this.stripeService.cancelSubscription(userId, cancelSubscriptionDto);
  }

  @Post('webhook')
  @ApiBody({ description: 'Raw webhook payload' })
  async handleWebhook(
    @Req() req: any,
    @Headers('stripe-signature') signature: string
  ) {
    return this.stripeService.handleWebhook(req.body, signature);
  }

}
