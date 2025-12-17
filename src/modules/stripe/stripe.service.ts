import { Injectable, HttpStatus, BadRequestException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

import {
  Subscription,
  SubscriptionDocument,
  SUBSCRIPTION_PLAN,
  SUBSCRIPTION_STATUS,
} from './subscription.schema';
import { User, UserDocument } from '../user/user.schema';
import { SerializeHttpResponse } from 'src/utils/serializer';
import { CreatePaymentDto, CancelSubscriptionDto } from './dto/subscription.dto';
import { SUBSCRIPTION_PLANS } from 'src/constants/stripe.constant';

@Injectable()
export class StripeService {
  private stripe?: Stripe;
  private readonly logger = new Logger(StripeService.name);

  private get isPaymentsEnabled(): boolean {
    // Toggle payments via ENV
    return this.configService.get<string>('USE_PAYMENTS') === 'true';
  }

  private get frontendBase(): string {
    // Where to bring the user back (local by default)
    return this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5173';
  }

  // Product price keys (keep your existing price IDs)
  private readonly PRICE_KEYS = {
    [SUBSCRIPTION_PLAN.CREATOR]: 'price_1S5OiRHsXs2PHaSLVZjjuLf2',
    [SUBSCRIPTION_PLAN.BUSINESS]: 'price_1S5OitHsXs2PHaSL1mgkBRoG',
  };

  constructor(
    @InjectModel(Subscription.name)
    private readonly subscriptionModel: Model<SubscriptionDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    private readonly configService: ConfigService,
  ) {
    // Only initialize Stripe when payments are enabled
    if (this.isPaymentsEnabled) {
      const stripeSecretKey = this.configService.get<string>('STRIPE_SECRET_KEY');
      if (!stripeSecretKey) {
        throw new Error('STRIPE_SECRET_KEY is not configured');
      }

      this.stripe = new Stripe(stripeSecretKey, {
        // use a stable apiVersion; change if your account requires newer
       apiVersion: "2025-08-27.basil",
      });
    } else {
      this.logger.warn('Payments disabled (USE_PAYMENTS=false): Stripe is bypassed.');
    }
  }

  /**
   * Create checkout or bypass payments and take user straight to onboarding.
   */
  async createCheckoutSession(userId: string, createPaymentDto: CreatePaymentDto) {
    const user = await this.userModel.findById(userId);
    if (!user) {
      return SerializeHttpResponse(null, HttpStatus.NOT_FOUND, 'User not found');
    }

    // BYPASS: no Stripe, immediately activate user & send onboarding redirect
    if (!this.isPaymentsEnabled) {
      const chosenPlan = createPaymentDto.plan || SUBSCRIPTION_PLAN.CREATOR;

      // Mark user "subscribed/active" for local onboarding
      await this.userModel.findByIdAndUpdate(userId, {
        isSubscribed: true,
      });

      // Upsert a lightweight local "subscription" record for consistency
      await this.subscriptionModel.findOneAndUpdate(
        { userId: new Types.ObjectId(userId) },
        {
          userId: new Types.ObjectId(userId),
          plan: chosenPlan,
          status: SUBSCRIPTION_STATUS.ACTIVE,
          isSubscriptionActive: true,
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // +30 days
        },
        { upsert: true, new: true },
      );

      this.logger.warn(
        `USE_PAYMENTS=false → Bypassing Stripe. User ${user.email} set active on plan=${chosenPlan}.`,
      );

      // FE should navigate to this route
      return SerializeHttpResponse(
        {
          checkoutUrl: null, // for FE safety
          redirect: '/onboarding',
        },
        HttpStatus.OK,
        'Payments bypassed; proceed to onboarding',
      );
    }

    // ===== Normal Stripe flow =====
    const priceId = this.PRICE_KEYS[createPaymentDto.plan];
    if (!priceId) {
      throw new BadRequestException('Invalid subscription plan');
    }

    try {
      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await this.stripe!.customers.create({
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          metadata: { userId },
        });
        customerId = customer.id;

        await this.userModel.findByIdAndUpdate(userId, { stripeCustomerId: customerId });
      }

      const successUrl = `${this.frontendBase}/success?session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = `${this.frontendBase}/pricing`;

      const session = await this.stripe!.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ['card'],
        line_items: [{ price: priceId, quantity: 1 }],
        mode: 'subscription',
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: { userId, plan: createPaymentDto.plan },
      });

      return SerializeHttpResponse(
        { checkoutUrl: session.url },
        HttpStatus.OK,
        'Checkout session created successfully',
      );
    } catch (error: any) {
      throw new BadRequestException(`Failed to create checkout session: ${error.message}`);
    }
  }

  async getPlans() {
    const plans = [SUBSCRIPTION_PLANS.CREATOR, SUBSCRIPTION_PLANS.BUSINESS];
    return SerializeHttpResponse(plans, HttpStatus.OK, 'Plans retrieved successfully');
  }

  async getSubscription(userId: string) {
    const subscription = await this.subscriptionModel
      .findOne({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 });

    if (!subscription) {
      return SerializeHttpResponse(null, HttpStatus.NOT_FOUND, 'No subscription found');
    }

    const subscriptionData = {
      ...subscription.toObject(),
      isSubscriptionActive: subscription.isSubscriptionActive,
      subscriptionStatus: subscription.isSubscriptionActive ? 'Active' : 'Inactive',
      willCancelAtPeriodEnd:
        subscription.status === SUBSCRIPTION_STATUS.ACTIVE &&
        subscription.canceledAt &&
        !subscription.endedAt,
    };

    return SerializeHttpResponse(
      subscriptionData,
      HttpStatus.OK,
      'Subscription retrieved successfully',
    );
  }

  async cancelSubscription(userId: string, cancelSubscriptionDto: CancelSubscriptionDto) {
    const subscription = await this.subscriptionModel.findOne({
      userId: new Types.ObjectId(userId),
      status: SUBSCRIPTION_STATUS.ACTIVE,
    });

    if (!subscription) {
      return SerializeHttpResponse(null, HttpStatus.NOT_FOUND, 'No active subscription found');
    }

    // BYPASS mode: just mark canceled locally, no Stripe API call
    if (!this.isPaymentsEnabled) {
      subscription.cancelReason = cancelSubscriptionDto?.reason || '';
      subscription.isSubscriptionActive = false;
      subscription.status = SUBSCRIPTION_STATUS.CANCELED;
      subscription.endedAt = new Date();
      await subscription.save();

      await this.userModel.findByIdAndUpdate(subscription.userId, { isSubscribed: false });

      return SerializeHttpResponse(
        {
          ...subscription.toObject(),
          message: 'Subscription canceled (payments disabled)',
          cancelAtPeriodEnd: false,
        },
        HttpStatus.OK,
        'Subscription canceled locally',
      );
    }

    // Normal Stripe cancel-at-period-end
    try {
      await this.stripe!.subscriptions.update(subscription.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });

      subscription.cancelReason = cancelSubscriptionDto?.reason || '';
      subscription.isSubscriptionActive = true; // active until current period end
      await subscription.save();

      return SerializeHttpResponse(
        {
          ...subscription.toObject(),
          message: 'Subscription will be canceled at the end of the current billing period',
          cancelAtPeriodEnd: true,
          currentPeriodEnd: subscription.currentPeriodEnd,
        },
        HttpStatus.OK,
        'Subscription will be canceled at the end of the current billing period',
      );
    } catch (error: any) {
      throw new BadRequestException(`Failed to cancel subscription: ${error.message}`);
    }
  }

  async handleWebhook(payload: any, signature: string) {
    // BYPASS mode: ignore webhooks
    if (!this.isPaymentsEnabled) {
      this.logger.warn('Payments disabled: ignoring webhook event.');
      return { received: true };
    }

    const webhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
    }

    try {
      const event = this.stripe!.webhooks.constructEvent(payload, signature, webhookSecret);
      switch (event.type) {
        case 'checkout.session.completed':
          await this.handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
          break;
        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
          break;
        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
          break;
        case 'invoice.payment_failed':
          await this.handlePaymentFailed(event.data.object as Stripe.Invoice);
          break;
        default:
          this.logger.log(`Unhandled event type: ${event.type}`);
      }
      return { received: true };
    } catch (error: any) {
      throw new BadRequestException(`Webhook signature verification failed: ${error.message}`);
    }
  }

  // ====== Stripe-handled flows (unchanged) ======

  private async handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
    const userId = session.metadata?.userId;
    const plan = session.metadata?.plan as SUBSCRIPTION_PLAN | undefined;

    if (!userId || !plan) {
      this.logger.error('Missing metadata in checkout session');
      return;
    }
    if (!session.subscription) {
      this.logger.error('No subscription ID in checkout session');
      return;
    }

    try {
      const subscription = await this.stripe!.subscriptions.retrieve(session.subscription as string);

      const existingSubscription = await this.subscriptionModel.findOne({
        userId: new Types.ObjectId(userId),
      });

      const startDate = subscription.start_date
        ? new Date(subscription.start_date * 1000)
        : new Date();
      const planData = subscription.items.data[0]?.price;
      const interval = (planData as any)?.recurring?.interval || 'month';
      const intervalCount = (planData as any)?.recurring?.interval_count || 1;

      let endDate = new Date(startDate);
      if (interval === 'month') endDate.setMonth(endDate.getMonth() + intervalCount);
      else if (interval === 'year') endDate.setFullYear(endDate.getFullYear() + intervalCount);
      else if (interval === 'week') endDate.setDate(endDate.getDate() + 7 * intervalCount);
      else if (interval === 'day') endDate.setDate(endDate.getDate() + intervalCount);

      const subscriptionData = {
        userId: new Types.ObjectId(userId),
        stripeSubscriptionId: subscription.id,
        stripeCustomerId: subscription.customer as string,
        stripePriceId: subscription.items.data[0].price.id,
        plan,
        status: subscription.status as SUBSCRIPTION_STATUS,
        currentPeriodStart: startDate,
        currentPeriodEnd: endDate,
        amount: subscription.items.data[0].price.unit_amount || 0,
        currency: subscription.currency,
        isSubscriptionActive:
          subscription.status === SUBSCRIPTION_STATUS.ACTIVE && !subscription.cancel_at_period_end,
      };

      if (existingSubscription) {
        await this.subscriptionModel.findOneAndUpdate(
          { userId: new Types.ObjectId(userId) },
          subscriptionData,
          { new: true },
        );
        this.logger.log(`Subscription updated successfully for user ${userId}`);
      } else {
        await this.subscriptionModel.create(subscriptionData);
        this.logger.log(`Subscription created successfully for user ${userId}`);
      }

      await this.userModel.findByIdAndUpdate(userId, { isSubscribed: true });
    } catch (error) {
      this.logger.error('Error handling checkout session completed:', error as any);
      throw error;
    }
  }

  private async handleSubscriptionUpdated(subscription: Stripe.Subscription) {
    const startDate =
      (subscription as any).current_period_start
        ? new Date((subscription as any).current_period_start * 1000)
        : new Date();
    const endDate =
      (subscription as any).current_period_end
        ? new Date((subscription as any).current_period_end * 1000)
        : new Date();

    const isActive =
      subscription.status === SUBSCRIPTION_STATUS.ACTIVE && !subscription.cancel_at_period_end;

    const updateData = {
      status: subscription.status as SUBSCRIPTION_STATUS,
      currentPeriodStart: startDate,
      currentPeriodEnd: endDate,
      canceledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : null,
      endedAt: subscription.ended_at ? new Date(subscription.ended_at * 1000) : null,
      isSubscriptionActive: isActive,
    };

    await this.subscriptionModel.findOneAndUpdate(
      { stripeSubscriptionId: subscription.id },
      updateData,
      { new: true },
    );
  }

  private async handleSubscriptionDeleted(subscription: Stripe.Subscription) {
    const dbSubscription = await this.subscriptionModel.findOneAndUpdate(
      { stripeSubscriptionId: subscription.id },
      {
        status: SUBSCRIPTION_STATUS.CANCELED,
        endedAt: new Date(),
        isSubscriptionActive: false,
      },
    );

    if (dbSubscription) {
      await this.userModel.findByIdAndUpdate(dbSubscription.userId, { isSubscribed: false });
    }
  }

  private async handlePaymentFailed(invoice: Stripe.Invoice) {
    this.logger.warn(`Payment failed: ${invoice.id}`);
  }
}
