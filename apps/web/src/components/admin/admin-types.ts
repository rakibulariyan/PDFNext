export type AdminModuleId =
  | "overview"
  | "analytics"
  | "users"
  | "roles"
  | "tools"
  | "jobs"
  | "failed-jobs"
  | "plans"
  | "tool-limits"
  | "coupons"
  | "campaigns"
  | "billing-settings"
  | "payments"
  | "revenue"
  | "support-overview"
  | "support-messages"
  | "support-templates"
  | "support-settings"
  | "support-logs"
  | "email-automations"
  | "legal-content"
  | "security"
  | "logs"
  | "settings-general"
  | "settings-api"
  | "settings-storage"
  | "system-health";

export interface AdminUserProfile {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  status: string;
  totp_enabled?: boolean;
  created_at: string;
}

export interface AdminStats {
  total_users: number;
  active_subscriptions: number;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  total_revenue_minor: number;
  currency: string;
}

export interface ToolItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  processing_mode: string;
  enabled: boolean;
  max_file_mb: number;
  max_files?: number;
  timeout_seconds: number;
}

export interface JobItem {
  id: string;
  tool_slug: string;
  user_id?: string | null;
  guest_session_id?: string | null;
  status: string;
  progress: number;
  input_bytes: number;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  admin_user_id?: string;
  action: string;
  target_entity: string;
  target_id: string;
  changes?: Record<string, unknown> | null;
  created_at: string;
}

export interface DailyMetricPoint {
  date: string;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  revenue_minor: number;
}

export interface ToolUsagePoint {
  tool_slug: string;
  tool_name: string;
  count: number;
}

export interface AdminAnalyticsData {
  daily_metrics: DailyMetricPoint[];
  top_tools: ToolUsagePoint[];
  status_breakdown: Record<string, number>;
}

export interface PlanItem {
  id: string;
  code: string;
  name: string;
  amount_minor: number;
  currency: string;
  billing_interval: string;
  entitlements: Record<string, unknown>;
  is_active: boolean;
}

export interface AdminSubscriptionItem {
  id: string;
  user_id: string;
  user_email: string;
  user_name?: string | null;
  plan_code: string;
  plan_name: string;
  amount_minor: number;
  original_amount_minor?: number | null;
  discount_minor?: number | null;
  paid_amount_minor?: number | null;
  coupon_code?: string | null;
  billing_interval?: string | null;
  source_type?: string | null;
  auto_renew?: boolean | null;
  currency: string;
  provider: string;
  provider_subscription_id: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_start?: string | null;
  current_period_end?: string | null;
  created_at: string;
}

export interface AdminPaymentItem {
  id: string;
  user_id: string;
  user_email: string;
  user_name?: string | null;
  subscription_id?: string | null;
  plan_code?: string | null;
  plan_name?: string | null;
  provider: string;
  provider_order_id?: string | null;
  provider_payment_id?: string | null;
  original_amount_minor?: number | null;
  discount_minor?: number | null;
  tax_minor?: number | null;
  amount_minor: number;
  currency: string;
  coupon_code?: string | null;
  billing_interval?: string | null;
  source_type?: string | null;
  payment_method?: string | null;
  status: string;
  verification_status?: string | null;
  refund_amount_minor?: number | null;
  refund_status?: string | null;
  gateway_fee_minor?: number | null;
  gateway_tax_minor?: number | null;
  error_description?: string | null;
  invoice_number?: string | null;
  captured_at?: string | null;
  created_at: string;
}

export interface AdminBillingSummary {
  currency: string;
  total_captured_revenue_minor: number;
  gross_order_value_minor: number;
  total_discounts_minor: number;
  total_refunds_minor: number;
  net_revenue_minor: number;
  gateway_fees_minor: number;
  gateway_taxes_minor: number;
  avg_transaction_value_minor: number;
  successful_payments: number;
  pending_payments: number;
  failed_payments: number;
  complimentary_subscriptions: number;
  mrr_minor: number;
}

export interface AdminSystemHealth {
  api_status: string;
  database_status: string;
  redis_status: string;
  storage_status: string;
  storage_free_mb?: number | null;
  storage_total_mb?: number | null;
  environment: string;
  version: string;
  checked_at: string;
}

export interface ContactStatsSummary {
  total: number;
  new: number;
  open: number;
  in_progress: number;
  waiting_for_user: number;
  resolved: number;
  closed: number;
}
