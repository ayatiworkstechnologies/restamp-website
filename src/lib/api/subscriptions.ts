/**
 * User-facing subscriptions (Restamp-backend app/routers/subscriptions.py):
 *   GET  /subscriptions/plans?role=   active, visible, admin-managed plans (public)
 *   GET  /subscriptions/me            the caller's current plan per role + limits/usage
 *   POST /subscriptions/bypass        TEMPORARY payment bypass: activates the chosen plan
 *                                     without payment (recorded as BYPASS, never as paid)
 * The backend checks that the plan's role equals the caller's current role, so the
 * bypass call runs in that role (withRole). It is idempotent per plan.
 */
import { apiGet, apiPost, isApiError } from './client';
import { withRole } from './auth';
import type { BackendRole } from './session';

export type PublicPlan = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  role: BackendRole;
  price_paise: number;
  duration_days: number | null;
  billing_cycle: string;
  listing_limit: number | null;
  lead_limit: number | null;
  location_limit: number | null;
  features: string[];
  recommended: boolean;
  is_free: boolean;
  version: number;
};

export type MySubscription = {
  id: number;
  plan: PublicPlan;
  status: string;
  start_date: string | null;
  end_date: string | null;
  source: string | null;
  payment_verified: boolean;
  payment_provider?: string | null;
  payment_status?: string | null;
  transaction_id?: string | null;
  total_price_paise?: number | null;
};

/** OWNER entry `usage` from GET /subscriptions/me (null limit/remaining = unlimited). */
export type OwnerPlanUsage = {
  listings_used: number;
  listing_limit: number | null;
  listings_remaining: number | null;
};

export type MySubscriptions = {
  current_role: BackendRole | null;
  subscriptions: Record<BackendRole, { subscription: MySubscription | null; usage: Record<string, number | string | null> }>;
};

export const listPublicPlans = async (role: BackendRole) =>
  (await apiGet<{ items: PublicPlan[] }>('/subscriptions/plans', { role }, false)).items;

export const getMySubscriptions = () => apiGet<MySubscriptions>('/subscriptions/me');

/** Continue on the payment page (when backend bypass_enabled === true): activate `planCode` for the caller in `role`. */
export const bypassActivate = (role: BackendRole, planCode: string) =>
  withRole(role, () => apiPost<MySubscription & { already_active: boolean }>('/subscriptions/bypass', { plan_code: planCode }));

export type PaymentConfigOut = {
  provider: 'razorpay' | 'none';
  razorpay_key_id: string | null;
  bypass_enabled: boolean;
  demo_mode: boolean;
};

export type PaymentCheckoutOut = {
  payment_id: number;
  provider: 'razorpay';
  razorpay_key_id: string;
  razorpay_order_id: string;
  amount_paise: number;
  currency: string;
  plan: {
    kind: 'buyer' | 'agent' | 'owner' | 'credits';
    code: string;
    name: string;
    price_paise: number;
    duration_days: number;
    locality_limit?: number | null;
  };
  unmatched_localities?: string[] | null;
  unavailable_localities?: string[] | null;
};

export type PaymentVerifyOut = {
  payment_id: number;
  status: 'INITIATED' | 'SUCCESS' | 'FAILED';
  activated: boolean;
  transaction_id?: string | null;
  amount_paise: number;
  manual_review?: boolean;
  review_reason?: string | null;
};

/** GET /payments/history: the caller's own payment records, newest first (every role). */
export type PaymentHistoryItem = {
  payment_id: number;
  provider: string;
  status: string;
  amount_paise: number;
  currency: string;
  plan_code: string | null;
  plan_name: string | null;
  provider_payment_id: string | null;
  provider_order_id: string | null;
  created_at: string | null;
  paid_at: string | null;
};

export const getPaymentHistory = async () =>
  (await apiGet<{ items: PaymentHistoryItem[] }>('/payments/history')).items;

/** GET /payments/{id}/invoice: SUCCESS payments only (409 otherwise, 404 for others' payments). */
export type PaymentInvoice = {
  invoice_number: string;
  issued_at: string;
  seller: { name: string; support?: string | null };
  buyer: { user_id: number; name?: string | null; email?: string | null };
  plan: { code?: string | null; name?: string | null; description?: string | null };
  payment: { provider: string; provider_payment_id?: string | null; provider_order_id?: string | null; paid_at?: string | null };
  amount_paise: number;
  currency: string;
  note: string;
};

export const getPaymentInvoice = (paymentId: number) => apiGet<PaymentInvoice>(`/payments/${paymentId}/invoice`);

/** 409 from POST /subscriptions/bypass or /payments/checkout: an active Owner plan still has posting credits. */
export const OWNER_PLAN_ACTIVE_WITH_CREDITS = 'OWNER_PLAN_ACTIVE_WITH_CREDITS';
export const isOwnerPlanActiveConflict = (e: unknown) =>
  isApiError(e) && e.status === 409 && e.code === OWNER_PLAN_ACTIVE_WITH_CREDITS;

export const getPaymentConfig = () => apiGet<PaymentConfigOut>('/payments/config');

export type BrokerPinPricingItem = {
  duration_days: 30 | 60;
  price_per_pin_paise: number;
  price_per_pin_rupees?: number;
  currency?: string;
  is_active?: boolean;
  version?: number;
  updated_at?: string | null;
};

export type BrokerPricingResponse = {
  currency: string;
  items: BrokerPinPricingItem[];
};

export const getBrokerPricing = () => apiGet<BrokerPricingResponse>('/broker/pricing', undefined, false);

export type DealerPurchasedLocationOut = {
  subscription_record_id: number;
  subscription_id: number;
  payment_id: number;
  group_id: number;
  pincode: string;
  primary_name: string;
  display_name: string;
  zone: string;
  localities: string[];
  locality_count: number;
  duration_days: number;
  unit_price_paise: number;
  purchased_at: string;
  expires_at: string;
  remaining_days: number;
  remaining_hours: number;
  expiring_soon: boolean;
  status: 'ACTIVE' | 'EXPIRED';
  selectable: boolean;
};

export type DealerPurchasedLocationsResponse = {
  active_count: number;
  expired_count: number;
  active: DealerPurchasedLocationOut[];
  expired: DealerPurchasedLocationOut[];
};

export const getBrokerPurchasedLocations = () =>
  withRole('BROKER', () => apiGet<DealerPurchasedLocationsResponse>('/broker/purchased-locations'));

export type DealerPinBypassOut = {
  has_plan: boolean;
  plan_code?: string | null;
  plan_name?: string | null;
  already_active?: boolean;
  bypass?: boolean;
  demo_mode?: boolean;
  payment_provider?: string | null;
  transaction_id: string;
  amount_paise: number;
  purchase: {
    subscription_id: number;
    duration_days: number;
    pin_count: number;
    unit_price_paise?: number | null;
    total_price_paise: number;
    start_date?: string | null;
    expires_at?: string | null;
    group_ids: number[];
    pincodes: string[];
  };
};

/** Dev/demo bypass for Dealer PIN-group purchases (server-priced; never in production). */
export const bypassDealerPins = (groupIds: number[], durationDays: 30 | 60, idempotencyKey: string) =>
  withRole('BROKER', () =>
    apiPost<DealerPinBypassOut>('/subscriptions/bypass/dealer-pins', {
      group_ids: groupIds,
      duration_days: durationDays,
      idempotency_key: idempotencyKey,
    }),
  );

export const createPaymentCheckout = (
  role: BackendRole,
  body: {
    kind: 'buyer' | 'agent' | 'owner' | 'credits';
    code: string;
    localities?: string[];
    group_ids?: number[];
    duration_days?: 30 | 60;
  },
) => withRole(role, () => apiPost<PaymentCheckoutOut>('/payments/checkout', body));

export const verifyPaymentSignature = (body: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) => apiPost<PaymentVerifyOut>('/payments/verify', body);

type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = { open: () => void; on: (event: string, cb: () => void) => void };
type RazorpayCtor = new (opts: Record<string, unknown>) => RazorpayInstance;

function loadRazorpayScript(): Promise<RazorpayCtor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Payments require a browser session.'));
  }
  const win = window as unknown as { Razorpay?: RazorpayCtor };
  if (win.Razorpay) return Promise.resolve(win.Razorpay);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => (win.Razorpay ? resolve(win.Razorpay) : reject(new Error('Razorpay failed to initialize.'))));
      existing.addEventListener('error', () => reject(new Error('Could not load Razorpay checkout.')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => (win.Razorpay ? resolve(win.Razorpay) : reject(new Error('Razorpay failed to initialize.')));
    script.onerror = () => reject(new Error('Could not load Razorpay checkout.'));
    document.head.appendChild(script);
  });
}

/**
 * Shared backend payment runner for Owner and Dealer plans:
 * 1. Reads GET /payments/config.
 * 2. Uses POST /subscriptions/bypass ONLY when config.bypass_enabled === true.
 * 3. Uses POST /payments/checkout -> Razorpay -> POST /payments/verify when Razorpay is configured.
 * 4. Fails explicitly when neither is available (never activates locally).
 */
export async function completePlanActivation(params: {
  role: 'OWNER' | 'BROKER';
  kind: 'owner' | 'agent';
  planCode: string;
  localities?: string[];
  group_ids?: number[];
  prefill?: { name?: string; email?: string; contact?: string };
}): Promise<{
  mode: 'bypass' | 'razorpay';
  paymentId?: number;
  transactionId?: string | null;
  unmatchedLocalities?: string[];
  unavailableLocalities?: string[];
}> {
  const cfg = await getPaymentConfig();

  if (cfg.bypass_enabled === true) {
    await bypassActivate(params.role, params.planCode);
    return { mode: 'bypass' };
  }

  if (cfg.provider === 'razorpay' && cfg.razorpay_key_id) {
    const order = await createPaymentCheckout(params.role, {
      kind: params.kind,
      code: params.planCode,
      localities: params.localities,
      group_ids: params.group_ids,
    });
    const Razorpay = await loadRazorpayScript();

    const verified = await new Promise<PaymentVerifyOut>((resolve, reject) => {
      let settled = false;
      const rzp = new Razorpay({
        key: order.razorpay_key_id,
        amount: order.amount_paise,
        currency: order.currency,
        order_id: order.razorpay_order_id,
        name: 'Restamp',
        description: order.plan.name,
        prefill: params.prefill,
        handler: async (res: RazorpaySuccessResponse) => {
          try {
            const verifyOut = await verifyPaymentSignature({
              razorpay_order_id: res.razorpay_order_id,
              razorpay_payment_id: res.razorpay_payment_id,
              razorpay_signature: res.razorpay_signature,
            });
            if (!settled) {
              settled = true;
              resolve(verifyOut);
            }
          } catch (err) {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        },
        modal: {
          ondismiss: () => {
            if (!settled) {
              settled = true;
              reject(new Error('Payment window was closed before completion.'));
            }
          },
        },
      });
      rzp.on('payment.failed', () => {
        if (!settled) {
          settled = true;
          reject(new Error('Payment could not be completed. Please try again.'));
        }
      });
      rzp.open();
    });

    if (!verified.activated) {
      throw new Error(verified.review_reason || 'Payment received, pending verification.');
    }

    return {
      mode: 'razorpay',
      paymentId: verified.payment_id,
      transactionId: verified.transaction_id ?? null,
      unmatchedLocalities: order.unmatched_localities ?? undefined,
      unavailableLocalities: order.unavailable_localities ?? undefined,
    };
  }

  throw new Error('Online payment is unavailable right now. You can skip for now and continue to your dashboard.');
}

export type DealerPinActivationResult = {
  mode: 'bypass' | 'razorpay';
  paymentId?: number;
  transactionId?: string | null;
  amountPaise: number;
  pinCount: number;
  durationDays: 30 | 60;
};

/**
 * Dealer AREA subscription activation (same flow as the mobile app):
 * 1. Validates groupIds (1..50) and durationDays (30|60).
 * 2. Reads GET /payments/config.
 * 3. When bypass_enabled === true, calls POST /subscriptions/bypass/dealer-pins with group_ids.
 * 4. When provider === 'razorpay' & razorpay_key_id, creates order via POST /payments/checkout
 *    with kind: 'agent', code: 'RESTAMP_AGENT_PIN_30'|'60', duration_days, group_ids,
 *    opens Razorpay, and verifies via POST /payments/verify.
 * 5. Never sends client prices or activates locally without backend confirmation.
 */
export async function completeDealerPinActivation(params: {
  durationDays: 30 | 60;
  groupIds: number[];
  idempotencyKey: string;
  prefill?: { name?: string; email?: string; contact?: string };
}): Promise<DealerPinActivationResult> {
  if (!params.groupIds.length) {
    throw new Error('Please select at least one PIN-code group.');
  }
  const cfg = await getPaymentConfig();

  if (cfg.bypass_enabled === true) {
    const out = await bypassDealerPins(params.groupIds, params.durationDays, params.idempotencyKey);
    return {
      mode: 'bypass',
      transactionId: out.transaction_id,
      amountPaise: out.amount_paise,
      pinCount: out.purchase?.pin_count ?? params.groupIds.length,
      durationDays: params.durationDays,
    };
  }

  if (cfg.provider === 'razorpay' && cfg.razorpay_key_id) {
    const code = params.durationDays === 60 ? 'RESTAMP_AGENT_PIN_60' : 'RESTAMP_AGENT_PIN_30';
    const order = await createPaymentCheckout('BROKER', {
      kind: 'agent',
      code,
      duration_days: params.durationDays,
      group_ids: params.groupIds,
      localities: [],
    });
    const Razorpay = await loadRazorpayScript();

    const verified = await new Promise<PaymentVerifyOut>((resolve, reject) => {
      let settled = false;
      const rzp = new Razorpay({
        key: order.razorpay_key_id,
        amount: order.amount_paise,
        currency: order.currency,
        order_id: order.razorpay_order_id,
        name: 'Restamp',
        description: order.plan.name,
        prefill: params.prefill,
        handler: async (res: RazorpaySuccessResponse) => {
          try {
            const verifyOut = await verifyPaymentSignature({
              razorpay_order_id: res.razorpay_order_id,
              razorpay_payment_id: res.razorpay_payment_id,
              razorpay_signature: res.razorpay_signature,
            });
            if (!settled) {
              settled = true;
              resolve(verifyOut);
            }
          } catch (err) {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        },
        modal: {
          ondismiss: () => {
            if (!settled) {
              settled = true;
              const err = new Error('Payment window was closed before completion.');
              (err as { code?: string }).code = 'PAYMENT_CANCELLED';
              reject(err);
            }
          },
        },
      });
      rzp.on('payment.failed', () => {
        if (!settled) {
          settled = true;
          const err = new Error('Payment could not be completed. Please try again.');
          (err as { code?: string }).code = 'PAYMENT_FAILED';
          reject(err);
        }
      });
      rzp.open();
    });

    if (verified.manual_review) {
      throw new Error(
        verified.review_reason === 'POSTER_TYPE_CONFLICT'
          ? 'This payment is under manual review due to an account poster-type conflict. No duplicate charge will be made.'
          : 'Your payment was received and is under review. Your PIN coverage will activate once verification completes.',
      );
    }

    if (!verified.activated || verified.status !== 'SUCCESS') {
      throw new Error(verified.review_reason || 'Payment received, pending verification.');
    }

    return {
      mode: 'razorpay',
      paymentId: verified.payment_id,
      transactionId: verified.transaction_id ?? null,
      amountPaise: verified.amount_paise,
      pinCount: params.groupIds.length,
      durationDays: params.durationDays,
    };
  }

  throw new Error('Online payment is unavailable right now. You can skip for now and continue to your dashboard.');
}

// ---------------------------------------------------------------------------
// CCAvenue (Non-Seamless Redirect Flow — Phase 3)
// ---------------------------------------------------------------------------

export type CCAvenueCheckoutOut = {
  payment_id: number;
  provider: 'cca_avenue';
  transaction_url: string;
  access_code: string;
  enc_request: string;
  order_id: string;
  amount_paise: number;
  currency: string;
  plan: {
    kind: 'buyer' | 'agent' | 'owner' | 'credits';
    code: string;
    name: string;
    price_paise: number;
    duration_days: number;
    locality_limit?: number | null;
    pin_count?: number | null;
    unit_price_paise?: number | null;
  };
  unmatched_localities?: string[] | null;
  unavailable_localities?: string[] | null;
};

export type CCAvenueStatusOut = {
  payment_id: number;
  order_id: string;
  status: 'INITIATED' | 'SUCCESS' | 'FAILED';
  activated: boolean;
  transaction_id?: string | null;
  amount_paise: number;
  currency: string;
  plan_code?: string | null;
};

export type CCAvenuePendingCheckout = {
  order_id: string;
  payment_id: number;
  role: BackendRole;
  kind: 'buyer' | 'agent' | 'owner' | 'credits';
  plan_code: string;
  plan_name: string;
  amount_paise: number;
  return_to: string;
};

const CCAVENUE_PENDING_KEY = 'restamp_ccav_pending';

export function saveCCAvenuePending(pending: CCAvenuePendingCheckout): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(CCAVENUE_PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Ignore storage quota errors; ?ref= on redirect still works.
  }
}

export function loadCCAvenuePending(): CCAvenuePendingCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(CCAVENUE_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CCAvenuePendingCheckout>;
    if (!parsed || typeof parsed.order_id !== 'string' || !parsed.order_id) return null;
    return parsed as CCAvenuePendingCheckout;
  } catch {
    return null;
  }
}

export function clearCCAvenuePending(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CCAVENUE_PENDING_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export const createCCAvenueCheckout = (
  role: BackendRole,
  body: {
    kind: 'buyer' | 'agent' | 'owner' | 'credits';
    code: string;
    localities?: string[];
    group_ids?: number[];
    duration_days?: 30 | 60;
    return_url?: string;
  },
) => withRole(role, () => apiPost<CCAvenueCheckoutOut>('/payments/cca-avenue/checkout', body));

export const verifyCCAvenueResponse = (encResp: string) =>
  apiPost<PaymentVerifyOut>('/payments/cca-avenue/verify', { enc_resp: encResp });

export const getCCAvenuePaymentStatus = (params: { ref?: string; order_id?: string }) => {
  const query: Record<string, string> = {};
  if (params.ref) query.ref = params.ref;
  if (params.order_id) query.order_id = params.order_id;
  return apiGet<CCAvenueStatusOut>('/payments/cca-avenue/status', query);
};

/**
 * Submit a standard HTML form POST to CCAvenue's Non-Seamless transaction URL
 * using only the backend-encrypted payload (`enc_request`) and public `access_code`.
 */
export function submitCCAvenueCheckoutForm(checkout: CCAvenueCheckoutOut): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Payments require a browser session.');
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = checkout.transaction_url;
  form.style.display = 'none';

  const encInput = document.createElement('input');
  encInput.type = 'hidden';
  encInput.name = 'encRequest';
  encInput.value = checkout.enc_request;

  const accessInput = document.createElement('input');
  accessInput.type = 'hidden';
  accessInput.name = 'access_code';
  accessInput.value = checkout.access_code;

  form.appendChild(encInput);
  form.appendChild(accessInput);
  document.body.appendChild(form);
  form.submit();
}

export async function startCCAvenueCheckout(params: {
  role: BackendRole;
  kind: 'buyer' | 'agent' | 'owner' | 'credits';
  planCode: string;
  localities?: string[];
  group_ids?: number[];
  duration_days?: 30 | 60;
  returnTo: string;
}): Promise<CCAvenueCheckoutOut> {
  if (typeof window === 'undefined') {
    throw new Error('Payments require a browser session.');
  }
  const returnUrl = `${window.location.origin}/payments/cca-avenue/result`;
  const checkout = await createCCAvenueCheckout(params.role, {
    kind: params.kind,
    code: params.planCode,
    localities: params.localities,
    group_ids: params.group_ids,
    duration_days: params.duration_days,
    return_url: returnUrl,
  });
  saveCCAvenuePending({
    order_id: checkout.order_id,
    payment_id: checkout.payment_id,
    role: params.role,
    kind: params.kind,
    plan_code: checkout.plan.code,
    plan_name: checkout.plan.name,
    amount_paise: checkout.amount_paise,
    return_to: params.returnTo,
  });
  submitCCAvenueCheckoutForm(checkout);
  return checkout;
}
