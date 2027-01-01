# PDFNext — Subscriptions, Usage Limits & Coupons

## Dynamic Plan Architecture
Plans are stored in `plans` using **integer minor currency units** (`amount_minor`, `monthly_price_minor`, `quarterly_price_minor`, `annual_price_minor`) to prevent floating-point rounding errors.

- **Free Plan** (`code = "free"`): `₹0`, 4 successful operations per tool per rolling 60-minute window, 40 MB server file limit, standard priority, standard OCR, 60-minute retention, guest access supported.
- **PDFNext Pro** (`code = "pro_monthly"`): `₹499/month` (`49900` paise), quarterly `₹1,349`, annual `₹4,788`, no free-tier hourly cap (subject to fair-use concurrency limits), 200 MB server file limit, priority processing queue, Advanced OCR, batch processing, 24-hour retention.

All pricing, features, visibility, recommended badges, and sort order are served live from `GET /api/v1/plans` and managed from `/admin`.

## Atomic Per-Tool Usage Limits
The centralized quota engine (`apps/api/app/services/quota_service.py`) tracks rolling 60-minute windows in `usage_events`:
- Reserve before processing (`POST /api/v1/quota/reserve`, supports `idempotency_key`).
- Finalize on success (`POST /api/v1/quota/finalize`).
- Release on failure/cancel (`POST /api/v1/quota/release`).
- Guest-to-account migration (`POST /api/v1/auth/link-guest`) transfers consumed usage so registering never resets limits.
- Pro subscribers bypass the free hourly cap while still respecting `concurrent_job_limit`.
- **Offline limitation**: Purely offline client-side browser processing cannot be reliably enforced server-side when disconnected.

## Coupons & Discounts
Managed in `/admin → Coupons & Discounts` and backed by `coupons`, `coupon_claims`, and `coupon_redemptions`.
- Supports `percentage`, `fixed` (minor units), `free_access`, and `trial_extension`.
- Server-authoritative validation rejects expired, inactive, exhausted, wrong-plan, wrong-interval, below-minimum, and duplicate redemptions, and clamps discounts so checkout totals can never be negative.
- Claimed coupons are preserved when a guest signs in or registers.
- Finalization uses row-level locking (`with_for_update`) to prevent concurrent over-redemption.

## API Summary
- `GET /api/v1/plans`
- `GET /api/v1/quota/me`, `GET /api/v1/quota/tools/{tool_slug}`, `POST /api/v1/quota/reserve|finalize|release`
- `POST /api/v1/coupons/validate`, `POST /api/v1/coupons/claim`, `GET /api/v1/coupons/claimed`, `DELETE /api/v1/coupons/claimed/{id}`
- `POST /api/v1/billing/subscriptions` (supports `billing_interval` & `coupon_code`)
- Admin (`require_admin` + audit log): `/api/v1/admin/plans`, `/api/v1/admin/tool-limits`, `/api/v1/admin/coupons`, `/api/v1/admin/billing-settings`, `/api/v1/admin/subscriptions/grant`
