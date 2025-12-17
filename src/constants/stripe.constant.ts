export const STRIPE_PRODUCTS = {
  CREATOR: {
    priceId: 'price_1S5OiRHsXs2PHaSLVZjjuLf2',
    name: 'Creator Plan',
    amount: 2999, // $29.99 in cents
    currency: 'usd',
  },
  BUSINESS: {
    priceId: 'price_1S5OitHsXs2PHaSL1mgkBRoG',
    name: 'Business Plan',
    amount: 4999, // $49.99 in cents
    currency: 'usd',
  },
};

export const SUBSCRIPTION_PLANS = {
  CREATOR: {
    id: 'creator',
    name: 'Creator Plan',
    description: 'For creators or aspiring Creators who want to grow their audience and post consistently with personalized, trend-aware content.',
    targetAudience: 'For creators & aspiring creators',
    originalPrice: 39.99,
    currentPrice: 29.99,
    currency: 'USD',
    interval: 'month',
    stripePriceId: 'price_1S5OiRHsXs2PHaSLVZjjuLf2',
    features: [
      'AI-powered strategy tailored to your role, niche & goals',
      'Weekly content plan for TikTok & Instagram',
      'Viral ready Hooks, CTAs, captions, scripts & visual guidance',
      'Content formats inspired by real trends',
      'Download strategy & content plan as PDF',
      '1 strategy refresh per month',
      'Platform-specific content types'
    ],
    isEarlyAccess: true
  },
  BUSINESS: {
    id: 'business',
    name: 'Business Plan',
    description: 'For small brands and service providers aiming to build trust and drive conversions through content.',
    targetAudience: 'For small brands & service providers',
    originalPrice: 59.99,
    currentPrice: 49.99,
    currency: 'USD',
    interval: 'month',
    stripePriceId: 'price_1S5OitHsXs2PHaSL1mgkBRoG',
    features: [
      'Includes everything in Creator Plan, plus:',
      'Business-specific content pillars: Testimonials, FAQs, Explainers, Brand Trust',
      'Growth-focused optimization tips for formats, timing & hooks',
      'Enhanced trend suggestions based on business niche',
      'Sales-driven tone & CTA optimization',
      'Strategy includes growth projection'
    ],
    isEarlyAccess: true
  }
};

export const STRIPE_WEBHOOK_EVENTS = {
  CHECKOUT_SESSION_COMPLETED: 'checkout.session.completed',
  CUSTOMER_SUBSCRIPTION_UPDATED: 'customer.subscription.updated',
  CUSTOMER_SUBSCRIPTION_DELETED: 'customer.subscription.deleted',
  INVOICE_PAYMENT_SUCCEEDED: 'invoice.payment_succeeded',
  INVOICE_PAYMENT_FAILED: 'invoice.payment_failed',
};
