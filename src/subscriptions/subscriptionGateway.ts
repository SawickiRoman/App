export type SubscriptionPlanId = 'annual' | 'monthly';
export type SubscriptionAvailability = 'active' | 'inactive' | 'unavailable';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  productId: string;
  localizedPrice: string;
  priceIls: number;
  trialDays: number;
  availableForPurchase: boolean;
}

export interface SubscriptionSnapshot {
  availability: SubscriptionAvailability;
  plans: Record<SubscriptionPlanId, SubscriptionPlan>;
}

export type SubscriptionActionResult =
  | { status: 'active'; snapshot: SubscriptionSnapshot }
  | { status: 'inactive'; snapshot: SubscriptionSnapshot }
  | { status: 'cancelled' };

export interface SubscriptionGateway {
  identify(userId: string): Promise<void>;
  reset(): Promise<void>;
  getSnapshot(): Promise<SubscriptionSnapshot>;
  purchase(planId: SubscriptionPlanId): Promise<SubscriptionActionResult>;
  restore(): Promise<SubscriptionActionResult>;
  subscribe(listener: (snapshot: SubscriptionSnapshot) => void): () => void;
}
