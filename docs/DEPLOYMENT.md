# PDFNext — Production Deployment Guide (Hostinger VPS · Ubuntu 24.04 · aaPanel)

- **Production URL:** `https://pdfnext.barakwebsoft.com`
- **Repository:** `https://github.com/rakibulariyan/PDFNext.git`
- **Default Branch:** `master`
- **Stack:** Next.js 14 (`apps/web`) + FastAPI (`apps/api`) + PostgreSQL 16 + Redis + RQ + Supervisor + aaPanel Nginx (No Docker)
- **VPS Capacity:** 4 GB RAM · 50 GB Storage

> **Important:** Commands are explicitly tagged as **`[root]`**, **`[www]`**, or **`[aaPanel UI]`**. Never install a second Nginx instance alongside aaPanel.

---

## Verified Application Architecture & Routes

- **HTML-to-PDF Engine:** Uses headless `chromium` / `google-chrome` binary directly (with `xhtml2pdf` fallback). **Playwright and Puppeteer are NOT required.**
- **Office Engine:** `libreoffice` (`soffice`) — `libreoffice-writer`, `libreoffice-calc`, `libreoffice-impress`.
- **PDF & OCR Engines:** `qpdf`, `tesseract-ocr`, `tesseract-ocr-eng`, `ocrmypdf`, `unpaper`.
- **Alembic Config:** `apps/api/alembic.ini` (always run from `apps/api`).
- **Exact OAuth & Webhook URLs:**
  - Google OAuth Callback: `https://pdfnext.barakwebsoft.com/api/v1/auth/google/callback`
  - Razorpay Webhook: `https://pdfnext.barakwebsoft.com/api/v1/webhooks/razorpay`
  - Email Provider Webhook: `https://pdfnext.barakwebsoft.com/api/v1/email/webhooks/provider`
- **Internal Ports (Localhost Only):**
  - Next.js: `127.0.0.1:3000`
  - FastAPI: `127.0.0.1:8000`
  - PostgreSQL 16: `127.0.0.1:5432`
  - Redis: `127.0.0.1:6379`

---

## Phase 1 — Verify Existing Software & Ports `[root]`

```bash
# 1. Check Node, npm, Redis, Nginx, PostgreSQL
node -v; npm -v; which redis-server nginx psql || true
ls /www/server/pgsql/bin/psql 2>/dev/null || echo "POSTGRES_NOT_IN_AAPANEL"

# 2. Verify www user exists
id www

# 3. Verify ports 3000 and 8000 are free
ss -tlnp | grep -E ':(3000|8000|5432|6379)\b' || echo "PORTS_CHECK_DONE"

# 4. Check disk and RAM (4 GB RAM / 50 GB disk)
free -h && df -h /
```
**Expected:** Node `v20+` or `v22+` (verified `v22.17.1`), `id www` returns a valid UID, ports `3000` and `8000` are unused.

---

## Phase 2 — Configure 2 GB Swap (4 GB RAM Protection) `[root]`

```bash
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
swapon --show
```

---

## Phase 3 — Install Missing System Packages `[root]`

```bash
apt-get update && apt-get install -y \
  git curl supervisor python3-venv python3-pip \
  qpdf tesseract-ocr tesseract-ocr-eng ocrmypdf unpaper \
  libreoffice-writer libreoffice-calc libreoffice-impress \
  chromium fonts-liberation fonts-dejavu-core
```

**Verify PDF binaries:**
```bash
qpdf --version && tesseract --version | head -n 1 && libreoffice --version && which chromium chromium-browser google-chrome
```

---

## Phase 4 — Install & Secure PostgreSQL 16 `[root]`

*(Skip if PostgreSQL 16 is already installed via aaPanel App Store.)*

```bash
apt-get install -y postgresql postgresql-client
systemctl enable --now postgresql

# Create restricted database user and database (replace YOUR_STRONG_DB_PASSWORD)
sudo -u postgres psql <<'SQL'
CREATE USER pdfnext WITH PASSWORD 'YOUR_STRONG_DB_PASSWORD';
CREATE DATABASE pdfnext OWNER pdfnext ENCODING 'UTF8' LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8' TEMPLATE template0;
REVOKE ALL ON DATABASE pdfnext FROM PUBLIC;
GRANT ALL PRIVILEGES ON DATABASE pdfnext TO pdfnext;
SQL

# Verify localhost-only listening and connection
grep -E "^listen_addresses" /etc/postgresql/*/main/postgresql.conf || echo "default localhost"
PGPASSWORD='YOUR_STRONG_DB_PASSWORD' psql -h 127.0.0.1 -U pdfnext -d pdfnext -c "SELECT version();"
```

---

## Phase 5 — Verify Redis (Localhost Only) `[root]`

```bash
systemctl status redis-server --no-pager | head -n 10
grep -E "^bind|^protected-mode" /etc/redis/redis.conf | head -n 5
redis-cli ping
```
**Expected:** `PONG` and `bind 127.0.0.1` (never expose port `6379` publicly).

---

## Phase 6 — aaPanel Website, DNS & SSL `[aaPanel UI]`

1. **DNS (`barakwebsoft.com`):** Create `A` record → Host: `pdfnext`, Value: `<HOSTINGER_VPS_IPV4>`.
2. **aaPanel → Website → Add Site:** Domain `pdfnext.barakwebsoft.com`, root `/www/wwwroot/pdfnext.barakwebsoft.com`.
3. **aaPanel → SSL → Let's Encrypt → Apply** for `pdfnext.barakwebsoft.com`. Confirm cert files exist:
   ```bash
   ls -l /www/server/panel/vhost/cert/pdfnext.barakwebsoft.com/
   ```

---

## Phase 7 — Clone Repository & Create Private Storage `[root]`

```bash
mkdir -p /www/wwwroot/pdfnext.barakwebsoft.com /var/lib/pdfflow/storage/tmp /var/backups/pdfnext
cd /www/wwwroot/pdfnext.barakwebsoft.com
rm -f index.html 404.html

git clone https://github.com/rakibulariyan/PDFNext.git .
git checkout master

chown -R www:www /www/wwwroot/pdfnext.barakwebsoft.com /var/lib/pdfflow /var/backups/pdfnext
chmod 700 /var/lib/pdfflow/storage/tmp
```

---

## Phase 8 — Production Environment Files `[root]`

```bash
cd /www/wwwroot/pdfnext.barakwebsoft.com

# Copy template ONLY if apps/api/.env does not already exist (never overwrite on updates!)
if [ ! -f apps/api/.env ]; then
  cp deploy/env.production.example apps/api/.env
  chmod 600 apps/api/.env
  chown www:www apps/api/.env
fi

# Generate 3 unique secrets for SECRET_KEY, GUEST_TOKEN_SECRET, AUTH_SECRET
openssl rand -hex 32
openssl rand -hex 32
openssl rand -hex 32

# Edit apps/api/.env with real PostgreSQL, Google OAuth, Razorpay, and Email values
nano apps/api/.env

# Frontend public env (NO secrets here!)
cat > apps/web/.env.local <<'EOF'
NEXT_PUBLIC_APP_URL=https://pdfnext.barakwebsoft.com
EOF
chown www:www apps/web/.env.local
chmod 600 apps/web/.env.local
```

---

## Phase 9 — Backend Setup, Backup & Safe Migrations `[www]`

```bash
cd /www/wwwroot/pdfnext.barakwebsoft.com/apps/api
sudo -u www python3 -m venv .venv
sudo -u www .venv/bin/pip install --upgrade pip
sudo -u www .venv/bin/pip install -r requirements.txt

# Always back up database BEFORE applying migrations
sudo -u www bash -c 'set -a; source .env; set +a; pg_dump "${DATABASE_URL/+psycopg/}" | gzip > /var/backups/pdfnext/pre-migrate-$(date +%F-%H%M).sql.gz'

# Apply Alembic migrations (cwd MUST be apps/api)
sudo -u www .venv/bin/python -m alembic upgrade head
sudo -u www .venv/bin/python -m alembic current
```

---

## Phase 10 — Frontend Build `[www]`

```bash
cd /www/wwwroot/pdfnext.barakwebsoft.com/apps/web
sudo -u www npm ci
sudo -u www npm run build
```

---

## Phase 11 — Supervisor & Non-Overlapping Email Cron `[root]`

```bash
cp /www/wwwroot/pdfnext.barakwebsoft.com/deploy/supervisor/pdfflow.conf /etc/supervisor/conf.d/pdfnext.conf
supervisorctl reread
supervisorctl update
supervisorctl status

# Install email worker cron idempotently with flock (prevents duplicates & overlaps)
CRON_LINE='*/2 * * * * flock -n /tmp/pdfnext-email.lock bash -c "cd /www/wwwroot/pdfnext.barakwebsoft.com/apps/api && .venv/bin/python -m app.email_worker >> /var/log/pdfnext-email.log 2>&1"'
touch /var/log/pdfnext-email.log && chown www:www /var/log/pdfnext-email.log
(crontab -u www -l 2>/dev/null | grep -v "app.email_worker"; echo "$CRON_LINE") | crontab -u www -
crontab -u www -l
```

---

## Phase 12 — aaPanel Nginx Reverse Proxy `[root]`

```bash
# Detect aaPanel nginx binary & config dir
which nginx
ls -l /www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf

# Backup aaPanel's generated vhost before replacing
cp /www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf /www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf.bak

# Copy PDFNext reverse proxy config (blocks .env, .py, .sqlite, .db, .log & dotfiles)
cp /www/wwwroot/pdfnext.barakwebsoft.com/deploy/nginx/pdfflow.conf /www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf

# Validate BEFORE reloading
nginx -t && systemctl reload nginx
```

> **If `nginx -t` fails:** Restore immediately with `cp /www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf.bak /www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf && nginx -t`.

---

## Phase 13 — Firewall Check (Safe for SSH & aaPanel) `[root]`

```bash
# Check current UFW rules BEFORE changing anything
ufw status verbose
# Ensure SSH (22), HTTP (80), HTTPS (443), and your aaPanel port are allowed.
# NEVER expose ports 3000, 8000, 5432, or 6379 publicly.
```

---

## Phase 14 — Live Smoke Tests & SEO Verification `[root]`

```bash
# Services & health
supervisorctl status
curl -fsS http://127.0.0.1:8000/api/v1/health && echo ""
curl -fsS -I https://pdfnext.barakwebsoft.com | head -n 10

# Security blocking checks (must return 403/404, NEVER 200)
curl -o /dev/null -s -w "ENV:%{http_code}\n" https://pdfnext.barakwebsoft.com/apps/api/.env
curl -o /dev/null -s -w "DOTGIT:%{http_code}\n" https://pdfnext.barakwebsoft.com/.git/config

# SEO checks
curl -fsS https://pdfnext.barakwebsoft.com/robots.txt
curl -fsS https://pdfnext.barakwebsoft.com/sitemap.xml | head -n 20
curl -fsS https://pdfnext.barakwebsoft.com/api/v1/plans | head -c 300 && echo ""
```

---

## Phase 15 — Safe Updates & Rollback `[root]`

```bash
# Safe Update (never overwrites .env; verifies build before restart)
cd /www/wwwroot/pdfnext.barakwebsoft.com
PREV=$(git rev-parse HEAD)
echo "Previous commit: $PREV"
sudo -u www git pull origin master
sudo -u www apps/api/.venv/bin/pip install -r apps/api/requirements.txt
sudo -u www bash -c 'cd apps/api && set -a && source .env && set +a && pg_dump "${DATABASE_URL/+psycopg/}" | gzip > /var/backups/pdfnext/pre-update-$(date +%F-%H%M).sql.gz'
sudo -u www bash -c 'cd apps/api && .venv/bin/python -m alembic upgrade head'
sudo -u www npm --prefix apps/web ci && sudo -u www npm --prefix apps/web run build
supervisorctl restart pdfnext:*

# Rollback (if anything fails after update)
cd /www/wwwroot/pdfnext.barakwebsoft.com
git checkout "$PREV"
sudo -u www npm --prefix apps/web run build
supervisorctl restart pdfnext:*
```

---

## Backup & Restore `[root]`

```bash
# Daily PostgreSQL backup cron (3:15 AM, 14-day retention)
BACKUP_CRON='15 3 * * * bash -c "set -a; source /www/wwwroot/pdfnext.barakwebsoft.com/apps/api/.env; set +a; pg_dump \"${DATABASE_URL/+psycopg/}\" | gzip > /var/backups/pdfnext/db-\$(date +\%F).sql.gz && find /var/backups/pdfnext -name \"db-*.sql.gz\" -mtime +14 -delete"'
(crontab -l 2>/dev/null | grep -v "db-"; echo "$BACKUP_CRON") | crontab -

# Restore (stop workers first; copy backup off-server regularly via rclone/S3)
supervisorctl stop pdfnext:*
gunzip -c /var/backups/pdfnext/<BACKUP_FILE>.sql.gz | psql -h 127.0.0.1 -U pdfnext -d pdfnext
supervisorctl start pdfnext:*
```

---

## Final GO / NO-GO Checklist
- **Code & Build:** **GO** — `master` (`3a61a92`), 49/49 backend tests passed, `tsc --noEmit` 0 errors, `test-seo.mjs` & `test-encoding.mjs` passed, 60/60 Next.js pages built cleanly.
- **Manual VPS Tasks Required Before Live Traffic:**
  1. Install PostgreSQL 16 (missing from `which psql` check) and missing apt packages.
  2. Create `pdfnext` DB user/password and populate `apps/api/.env` + `apps/web/.env.local`.
  3. Issue Let's Encrypt SSL in aaPanel and install `/www/server/panel/vhost/nginx/pdfnext.barakwebsoft.com.conf`.
  4. Configure Google OAuth, Razorpay keys/webhook, and verified SMTP/Resend DNS (`SPF`/`DKIM`/`DMARC`).
  5. Configure off-server encrypted backup sync (`rclone` / Backblaze / S3).
