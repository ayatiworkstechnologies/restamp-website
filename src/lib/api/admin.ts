/**
 * Admin API (/admin/*), shapes from Restamp-backend app/schemas.py
 * (AdminMeOut, AdminDashboardOut, AdminListingRow/DetailOut, AdminUserRow/DetailOut,
 * AdminEnquiryRow/DetailOut, AdminAuditLogRow, AdminSubscriptionRow, AdminPaymentRow).
 *
 * Authorization is entirely server-side: every endpoint checks the caller's
 * admin_accounts row and one permission of its admin_role on each request.
 * Nothing here (or in the UI) decides who is an admin; a non-admin gets 403.
 */
import { apiDownloadBlob, apiGet, apiPost, apiPut, Page } from './client';
import type { OwnerListingOut } from './owner';

export type AdminMe = { user_id: number; display_name: string; admin_role: string; role_label: string; permissions: string[] };

export type AdminDashboard = {
  listings_total: number;
  listings_live: number;
  listings_pending: number;
  listings_rejected: number;
  enquiries_total: number;
  enquiries_open: number;
  users_total: number;
  users_suspended: number;
  buyers: number;
  owners: number;
  brokers: number;
  admins: number;
  unavailable: string[];
};

export type AdminListingRow = {
  listing_id: number;
  posted_as?: 'OWNER' | 'MEDIATOR' | string | null;
  title: string;
  property_type: string;
  transaction_type: string;
  price_paise: number;
  price_period: string;
  price_display: string;
  verification_status: 'PENDING' | 'VERIFIED' | 'REJECTED' | string;
  listing_status: string;
  removed: boolean;
  submitted_at: string | null;
  owner_user_id: number;
  owner_name: string | null;
  locality: string;
  city: string;
  pincode: string;
  cover_image_url: string | null;
};

export type VerificationEvent = {
  attempt_no: number;
  action: string | null;
  actor: string | null;
  result: string;
  reason: string | null;
  category: string | null;
  triggered_at: string | null;
  triggered_by_user_id: number | null;
};

export type AdminListingDetail = {
  listing: OwnerListingOut & { gallery?: string[]; amenities?: string[]; photos?: { url: string; category?: string | null }[] };
  owner: { user_id: number; display_name: string | null; status: string | null };
  verification_history: VerificationEvent[];
};

export type AdminUserRow = {
  user_id: number;
  display_name: string | null;
  status: 'active' | 'suspended' | 'closed' | string;
  current_role: 'BUYER' | 'OWNER' | 'BROKER' | null;
  admin_role: string | null;
  joined_at: string | null;
};

export type AdminUserDetail = AdminUserRow & {
  phone: string | null;
  providers: string[];
  activity: { listings_owned: number; enquiries_sent: number; enquiries_received: number; visits_requested: number; broker_covered_locations: number };
};

export type AdminEnquiryRow = {
  id: number;
  status: 'NEW' | 'CONTACTED' | 'CLOSED' | string;
  closing_reason: string | null;
  created_at: string | null;
  property_listing_id: number;
  listing_title: string | null;
  buyer_user_id: number;
  buyer_name: string | null;
  owner_user_id: number;
  owner_name: string | null;
  message_count: number;
  last_message: string | null;
  last_message_at: string | null;
};

export type AdminEnquiryDetail = AdminEnquiryRow & {
  messages: { id: number | null; body: string; sender: 'BUYER' | 'OWNER'; created_at: string | null }[];
};

export type AdminAuditLog = {
  id: number;
  actor_user_id: number;
  actor_name: string | null;
  action: string;
  entity: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string | null;
};

export type AdminSubscription = {
  id: number;
  user_id: number;
  user_name: string | null;
  user_current_role: string | null;
  plan_code: string;
  plan_name: string;
  price_paise: number;
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | string;
  start_date: string | null;
  end_date: string | null;
  payment_id: number;
  payment_provider: string;
  /** Not a real payment (simulated, temporary bypass, admin assignment or free trial): no money was charged. */
  simulated: boolean;
  plan_role?: string | null;
  source?: string | null;
  usage?: { listings_used?: number; leads_used?: number; localities_used?: number };
};

export type AdminPayment = {
  id: number;
  user_id: number;
  user_name: string | null;
  plan_code: string | null;
  plan_name: string | null;
  provider: string;
  simulated: boolean;
  provider_payment_id: string | null;
  amount_paise: number;
  currency: string;
  status: 'INITIATED' | 'SUCCESS' | 'FAILED' | string;
  created_at: string | null;
  paid_at: string | null;
};

type Q = Record<string, string | number | boolean | undefined>;
const MAX = 100; // backend page_size cap

export const getAdminMe = () => apiGet<AdminMe>('/admin/me');
export const getAdminDashboard = () => apiGet<AdminDashboard>('/admin/dashboard');

export type AdminMediaOut = {
  id: number;
  property_listing_id: number;
  listing_title: string | null;
  listing_verification_status: string | null;
  owner_user_id: number | null;
  url: string;
  category: string | null;
  order_index: number;
  mime_type: string | null;
  byte_size: number | null;
  moderation_status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  moderation_reason: string | null;
  moderated_by: number | null;
  moderated_at: string | null;
  uploaded_at: string | null;
};

export const listAdminListings = (q: Q = {}) => apiGet<Page<AdminListingRow>>('/admin/listings', { page_size: MAX, ...q });
export const getAdminListing = (id: number) => apiGet<AdminListingDetail>(`/admin/listings/${id}`);
export const verifyAdminListing = (id: number) => apiPost<AdminListingDetail>(`/admin/listings/${id}/verify`);
export const rejectAdminListing = (id: number, reason: string, category?: string) =>
  apiPost<AdminListingDetail>(`/admin/listings/${id}/reject`, category ? { reason, category } : { reason });

export const listAdminMedia = (q: Q = {}) => apiGet<Page<AdminMediaOut>>('/admin/media', { page_size: 20, ...q });
export const getAdminMedia = (mediaId: number) => apiGet<AdminMediaOut>(`/admin/media/${mediaId}`);
export const approveAdminMedia = (mediaId: number) => apiPost<AdminMediaOut>(`/admin/media/${mediaId}/approve`);
export const rejectAdminMedia = (mediaId: number, reason: string) =>
  apiPost<AdminMediaOut>(`/admin/media/${mediaId}/reject`, { reason });

export const listAdminUsers = (q: Q = {}) => apiGet<Page<AdminUserRow>>('/admin/users', { page_size: MAX, ...q });
export const getAdminUser = (id: number) => apiGet<AdminUserDetail>(`/admin/users/${id}`);
export const suspendAdminUser = (id: number, reason: string) => apiPost<AdminUserDetail>(`/admin/users/${id}/suspend`, { reason });
export const reactivateAdminUser = (id: number) => apiPost<AdminUserDetail>(`/admin/users/${id}/reactivate`);

export const listAdminEnquiries = (q: Q = {}) => apiGet<Page<AdminEnquiryRow>>('/admin/enquiries', { page_size: MAX, ...q });
export const getAdminEnquiry = (id: number) => apiGet<AdminEnquiryDetail>(`/admin/enquiries/${id}`);

export const listAdminAuditLogs = (q: Q = {}) => apiGet<Page<AdminAuditLog>>('/admin/audit-logs', { page_size: MAX, ...q });
export const listAdminSubscriptions = (q: Q = {}) => apiGet<Page<AdminSubscription>>('/admin/subscriptions', { page_size: MAX, ...q });
export const listAdminPayments = (q: Q = {}) => apiGet<Page<AdminPayment>>('/admin/payments', { page_size: MAX, ...q });

// Free-plan allowances (Module 2)
export type FreeAllowanceItem = {
  role: 'BUYER' | 'OWNER' | 'BROKER';
  label: string;
  allowance_limit: number;
  unit: string;
  version: number;
  updated_at: string | null;
  accounts_with_usage?: number;
  total_free_consumed?: number;
  accounts_at_or_above_limit?: number;
  accounts_exceeding_limit?: number;
};
export type AdminFreeAllowancesOut = {
  items: FreeAllowanceItem[];
  owner_free_posts: number;
  buyer_free_credits: number;
  dealer_free_pin_slots: number;
};
export const getAdminFreeAllowances = () => apiGet<AdminFreeAllowancesOut>('/admin/free-allowances');
export const updateAdminFreeAllowances = (body: { owner_free_posts?: number; buyer_free_credits?: number; dealer_free_pin_slots?: number; reason?: string }) =>
  apiPut<AdminFreeAllowancesOut>('/admin/free-allowances', body);

// Invoice management (Module 3)
export type AdminInvoiceTemplate = {
  id: number;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  title: string;
  brand_name: string;
  legal_name: string;
  address: string;
  email: string;
  phone: string;
  gstin: string;
  cgst_rate: number;
  sgst_rate: number;
  accent_color: string;
  show_logo: boolean;
  show_transaction_id: boolean;
  show_payment_details: boolean;
  notes: string;
  footer_text: string;
  logo_url?: string | null;
  updated_by_admin_id?: number | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
};
export type AdminInvoiceTemplateState = {
  published: AdminInvoiceTemplate;
  draft: AdminInvoiceTemplate | null;
  history: AdminInvoiceTemplate[];
};
export type AdminInvoiceDelivery = {
  id: number;
  invoice_id: number;
  channel: string;
  recipient_email: string;
  status: 'QUEUED' | 'SENT' | 'FAILED';
  email_outbox_id?: number | null;
  provider_message_id?: string | null;
  error_message?: string | null;
  initiated_by_admin_id?: number | null;
  created_at: string;
  delivered_at?: string | null;
};
export type AdminInvoice = {
  id: number;
  invoice_number: string;
  payment_id: number;
  user_id: number;
  subscription_id?: number | null;
  template_id?: number | null;
  template_version: number;
  issued_at: string;
  transaction_id?: string | null;
  provider: string;
  plan_code?: string | null;
  plan_name?: string | null;
  plan_description?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  currency: string;
  gross_paise: number;
  taxable_paise: number;
  cgst_rate: number;
  sgst_rate: number;
  cgst_paise: number;
  sgst_paise: number;
  total_paise: number;
  is_gst_invoice: boolean;
  document_title: string;
  template_snapshot: Record<string, unknown>;
  snapshot_payload: Record<string, unknown>;
  created_at: string;
  deliveries: AdminInvoiceDelivery[];
  payment?: Record<string, unknown> | null;
};

export const getAdminInvoiceTemplate = () => apiGet<AdminInvoiceTemplateState>('/admin/invoice-template');
export const saveAdminInvoiceTemplate = (body: Omit<AdminInvoiceTemplate, 'id' | 'version' | 'status' | 'updated_by_admin_id' | 'published_at' | 'created_at' | 'updated_at'> & { publish?: boolean }) =>
  apiPut<AdminInvoiceTemplateState>('/admin/invoice-template', body);
export const publishAdminInvoiceTemplate = () => apiPost<AdminInvoiceTemplateState>('/admin/invoice-template/publish');
export const listAdminInvoices = (q: Q = {}) => apiGet<Page<AdminInvoice>>('/admin/invoices', { page_size: 50, ...q });
export const getAdminInvoice = (id: number) => apiGet<AdminInvoice>(`/admin/invoices/${id}`);
export const downloadAdminInvoicePdf = (id: number, fallback = 'invoice.pdf') => apiDownloadBlob(`/admin/invoices/${id}/download`, fallback);
export const deliverAdminInvoice = (id: number, recipient_email?: string) =>
  apiPost<AdminInvoiceDelivery>(`/admin/invoices/${id}/deliver`, recipient_email ? { recipient_email } : {});

// Notification campaigns (Module 4)
export type AdminNotificationCampaign = {
  id: number;
  title: string;
  message: string;
  kind: string;
  target_type: 'ALL' | 'ROLE' | 'USERS';
  target_role?: 'OWNER' | 'BUYER' | 'BROKER' | null;
  target_user_ids: number[];
  send_push: boolean;
  send_email: boolean;
  link?: string | null;
  status: 'QUEUED' | 'PARTIAL' | 'SENT' | 'FAILED';
  total_recipients: number;
  created_by_admin_id?: number | null;
  created_at: string;
  updated_at: string;
  stats: {
    push_total: number;
    push_pending: number;
    push_sent: number;
    push_delivered: number;
    push_failed: number;
    email_total: number;
    email_pending: number;
    email_sent: number;
    email_failed: number;
  };
};
export type AdminNotificationDelivery = {
  id: number;
  campaign_id: number;
  user_id: number;
  user_name: string;
  channel: 'PUSH' | 'EMAIL';
  recipient_ref?: string | null;
  status: 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED';
  attempts: number;
  provider_ref?: string | null;
  error_reason?: string | null;
  last_attempt_at?: string | null;
  sent_at?: string | null;
  delivered_at?: string | null;
  created_at: string;
};
export const listAdminNotificationCampaigns = (q: Q = {}) => apiGet<Page<AdminNotificationCampaign>>('/admin/notifications', { page_size: 50, ...q });
export const createAdminNotificationCampaign = (body: {
  title: string;
  message: string;
  kind?: 'ANNOUNCEMENT' | 'OFFER' | 'ALERT';
  target_type: 'ALL' | 'ROLE' | 'USERS';
  target_role?: 'OWNER' | 'BUYER' | 'BROKER';
  user_ids?: number[];
  send_push: boolean;
  send_email: boolean;
  link?: string;
}) => apiPost<AdminNotificationCampaign>('/admin/notifications', body);
export const listAdminNotificationDeliveries = (campaignId: number, q: Q = {}) =>
  apiGet<{ campaign_id: number; items: AdminNotificationDelivery[]; page: number; page_size: number; total: number }>(`/admin/notifications/${campaignId}/deliveries`, { page_size: 100, ...q });
export const retryAdminNotificationFailures = (campaignId: number, channel?: 'PUSH' | 'EMAIL') =>
  apiPost<{ campaign: AdminNotificationCampaign; attempted: number; queued: number; still_failed: number }>(
    `/admin/notifications/${campaignId}/retry`,
    channel ? { channel } : {},
  );

/** Fetch every page of a paginated admin list (capped to keep the console responsive). */
export async function fetchAll<T>(load: (q: Q) => Promise<Page<T>>, q: Q = {}, maxPages = 10): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await load({ ...q, page });
    out.push(...res.items);
    if (out.length >= res.total || res.items.length === 0) break;
  }
  return out;
}

export type AdminAgentPinPricingTier = {
  duration_days: 30 | 60;
  price_per_pin_paise: number;
  price_per_pin_rupees: number;
  currency: string;
  is_active: boolean;
  version: number;
  published_at?: string | null;
  updated_at?: string | null;
  has_draft?: boolean;
  draft_price_per_pin_paise?: number | null;
  draft_price_per_pin_rupees?: number | null;
};

export const getAdminAgentPricing = () =>
  apiGet<{ currency: string; items: AdminAgentPinPricingTier[] }>('/admin/agent-pricing');

export const saveAdminAgentPricingDraft = (
  durationDays: 30 | 60,
  pricePerPinPaise: number,
  note?: string,
) =>
  apiPut<AdminAgentPinPricingTier>(`/admin/agent-pricing/${durationDays}`, {
    price_per_pin_paise: pricePerPinPaise,
    publish: false,
    ...(note ? { note } : {}),
  });

export const publishAdminAgentPricing = (durationDays: 30 | 60, note?: string) =>
  apiPost<AdminAgentPinPricingTier>(
    `/admin/agent-pricing/${durationDays}/publish`,
    note ? { note } : {},
  );

export const discardAdminAgentPricingDraft = (durationDays: 30 | 60) =>
  apiPost<AdminAgentPinPricingTier>(`/admin/agent-pricing/${durationDays}/discard-draft`, {});
