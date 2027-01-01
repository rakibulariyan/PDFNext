# PDFNext — Marketing Campaigns & Promotional Popups

## Overview
PDFNext includes a centralized promotional popup and campaign engine managed from `/admin → Marketing Campaigns` without code changes or redeployment.

## Default Behavior & Respectful UX
- **Active browsing delay**: Default `120` seconds of *active* tab time (`document.visibilityState === "visible"` pauses the timer when the user switches tabs).
- **Frequency capping**: Default maximum `1` promotional popup per browsing session and `24`-hour dismissal cooldown stored client-side per campaign.
- **Non-interruptive**: Never opens while another dialog is open (auth modal, usage limit modal, confirmation modal), and never runs on `/admin`, `/login`, or `/register`.
- **Audience targeting**: Automatically excludes active Pro subscribers from free-to-Pro upgrade campaigns.

## Real Analytics
Every campaign event (`impression`, `dismiss`, `cta_click`, `claim`, `checkout_start`, `purchase`) is stored in `campaign_events` and aggregated live by `GET /api/v1/admin/marketing/analytics`. Zero dummy or fabricated metrics are used.

## API Endpoints
- `GET /api/v1/marketing/active?page_path=/...`
- `POST /api/v1/marketing/events`
- Admin (`require_admin` + audit log): `GET/POST /api/v1/admin/campaigns`, `PATCH /api/v1/admin/campaigns/{id}`, `GET /api/v1/admin/marketing/analytics`
