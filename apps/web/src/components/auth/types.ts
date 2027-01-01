export type AuthModalView =
  | "signin"
  | "signup"
  | "forgot-password"
  | "reset-password"
  | "verify-email";

export interface UserProfile {
  id: string;
  email: string;
  name?: string | null;
  avatar_url?: string | null;
  auth_provider: string;
  email_verified: boolean;
  email_verified_at?: string | null;
  role: string;
  status: string;
  totp_enabled?: boolean;
  has_password: boolean;
  connected_providers: string[];
  preferences?: Record<string, unknown>;
  created_at: string;
  last_login_at?: string | null;
}

export interface SessionItem {
  id: string;
  device_label?: string | null;
  auth_scope: string;
  remember_me: boolean;
  is_current: boolean;
  created_at: string;
  last_active_at?: string | null;
  expires_at: string;
}

export interface LoginActivityItem {
  id: string;
  provider: string;
  event_type: string;
  failure_reason?: string | null;
  created_at: string;
}
