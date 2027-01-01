# PDFNext — Production Deployment Guide (`https://pdfnext.barakwebsoft.com`)

Target environment: **Hostinger VPS · Ubuntu 24.04 LTS · aaPanel · 4 GB RAM · 50 GB Storage · No Docker**.

## Architecture & Ports (Localhost-Only)
| Service | Bind Address | Process Manager | Est. RAM |
|---|---|---|---|
| Next.js Web (`apps/web`) | `127.0.0.1:3000` | Supervisor (`pdfnext-web`) | ~250–400 MB |
| FastAPI API (`apps/api`, 1 worker) | `127.0.0.1:8000` | Supervisor (`pdfnext-api`) | ~200–350 MB |
| RQ PDF Worker (`app.worker`, conc. 1) | Redis queue | Supervisor (`pdfnext-worker`) | ~250–600 MB (peak) |
| Email Worker (`app.email_worker`) | Cron (every 2m) | cron | ~60 MB transient |
| PostgreSQL 16 | `127.0.0.1:5432` | aaPanel / systemd | ~250–400 MB |
| Redis | `127.0.0.1:6379` | aaPanel / systemd | ~50–100 MB |
| Nginx + aaPanel + OS | `80`, `443` | aaPanel | ~350–500 MB |

## 1. DNS Configuration
In your DNS provider for `barakwebsoft.com`:
- Type: **A**
- Name: **`pdfnext`**
- Value: `<YOUR_HOSTINGER_VPS_IPV4>`
- TTL: `300` (or Auto)

## 2. System Packages (Ubuntu 24.04 LTS)
```bash
sudo apt-get update && sudo apt-get install -y \
  git curl supervisor python3-venv python3-pip \
  qpdf tesseract-ocr tesseract-ocr-eng ocrmypdf unpaper \
  libreoffice-writer libreoffice-calc libreoffice-impress \
  chromium fonts-liberation fonts-dejavu-core
```

## 3. Clone & Prepare Directories
```bash
sudo mkdir -p /www/wwwroot/pdfnext.barakwebsoft.com /var/lib/pdfflow/storage/tmp
sudo chown -R www:www /www/wwwroot/pdfnext.barakwebsoft.com /var/lib/pdfflow
sudo chmod 700 /var/lib/pdfflow/storage/tmp

cd /www/wwwroot/pdfnext.barakwebsoft.com
git clone <YOUR_GITHUB_REPO_URL> .
git checkout master
```

## 4. Environment Configuration
```bash
cp deploy/env.production.example apps/api/.env
chmod 600 apps/api/.env
chown www:www apps/api/.env
# Generate 3 distinct 64-char secrets:
openssl rand -hex 32
openssl rand -hex 32
openssl rand -hex 32
# Edit apps/api/.env and apps/web/.env.local with live values
echo "NEXT_PUBLIC_APP_URL=https://pdfnext.barakwebsoft.com" > apps/web/.env.local
```

### Exact Production Callback & Webhook URLs
- **Google OAuth Redirect URI**: `https://pdfnext.barakwebsoft.com/api/v1/auth/google/callback`
- **Razorpay Webhook URL**: `https://pdfnext.barakwebsoft.com/api/v1/webhooks/razorpay`
- **Email Provider Webhook URL**: `https://pdfnext.barakwebsoft.com/api/v1/email/webhooks/provider`

## 5. Backend Setup & Safe Migrations
```bash
cd /www/wwwroot/pdfnext.barakwebsoft.com/apps/api
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m alembic upgrade head
```

## 6. Frontend Build
```bash
cd /www/wwwroot/pdfnext.barakwebsoft.com/apps/web
npm ci
npm run build
```

## 7. Supervisor, Cron & Nginx
```bash
sudo cp /www/wwwroot/pdfnext.barakwebsoft.com/deploy/supervisor/pdfflow.conf /etc/supervisor/conf.d/pdfnext.conf
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl status

# Cron for email queue (every 2 min)
(crontab -u www -l 2>/dev/null; echo "*/2 * * * * cd /www/wwwroot/pdfnext.barakwebsoft.com/apps/api && .venv/bin/python -m app.email_worker >> /var/log/pdfnext-email.log 2>&1") | crontab -u www -

# Nginx (after issuing Let's Encrypt SSL for pdfnext.barakwebsoft.com in aaPanel)
sudo cp /www/wwwroot/pdfnext.barakwebsoft.com/deploy/nginx/pdfflow.conf /etc/nginx/sites-available/pdfnext.barakwebsoft.com.conf
sudo ln -sf /etc/nginx/sites-available/pdfnext.barakwebsoft.com.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 8. Backup, Update & Rollback
```bash
# Backup PostgreSQL
pg_dump "$DATABASE_URL" | gzip > /var/backups/pdfnext-$(date +%F).sql.gz

# Update deployment
cd /www/wwwroot/pdfnext.barakwebsoft.com
git fetch origin && git checkout <APPROVED_TAG_OR_COMMIT>
apps/api/.venv/bin/python -m alembic upgrade head
npm --prefix apps/web ci && npm --prefix apps/web run build
sudo supervisorctl restart pdfnext:*

# Rollback
git checkout <PREVIOUS_COMMIT>
npm --prefix apps/web run build
sudo supervisorctl restart pdfnext:*
```
