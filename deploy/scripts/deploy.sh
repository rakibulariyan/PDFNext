#!/usr/bin/env bash
# PDFFlow Automated Production Deployment Script
# Target: Ubuntu 24.04 LTS (aaPanel / Supervisor / Nginx)

set -euo pipefail

APP_DIR="/var/www/pdfflow"
SECRETS_DIR="/etc/pdfflow"
STORAGE_DIR="/var/lib/pdfflow/storage/tmp"

echo "=== [1/6] Validating Environment and Permissions ==="
if [ ! -d "$APP_DIR" ]; then
    echo "Error: Application directory $APP_DIR does not exist."
    exit 1
fi

if [ -f "$SECRETS_DIR/pdfflow.env" ]; then
    echo "Loading production secrets from $SECRETS_DIR/pdfflow.env"
    set -a
    source "$SECRETS_DIR/pdfflow.env"
    set +a
else
    echo "Warning: $SECRETS_DIR/pdfflow.env not found. Ensure environment variables are loaded."
fi

mkdir -p "$STORAGE_DIR"
chown -R www:www "$STORAGE_DIR"
chmod 700 "$STORAGE_DIR"

echo "=== [2/6] Pulling Latest Production Code ==="
cd "$APP_DIR"
git fetch origin master
git reset --hard origin/master

echo "=== [3/6] Updating Python API Dependencies & Migrations ==="
cd "$APP_DIR/apps/api"
if [ ! -d ".venv" ]; then
    python3 -m venv .venv
fi
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install -r requirements.txt

# Run Alembic migrations
if [ -f "alembic.ini" ]; then
    ./.venv/bin/alembic upgrade head
fi

echo "=== [4/6] Building Next.js Web Application ==="
cd "$APP_DIR/apps/web"
npm ci
npm run build

echo "=== [5/6] Syncing Supervisor Configurations ==="
cp "$APP_DIR/deploy/supervisor/pdfflow.conf" /etc/supervisor/conf.d/
supervisorctl reread
supervisorctl update

echo "=== [6/6] Restarting PDFFlow Services ==="
supervisorctl restart pdfflow:*

# Reload Nginx
nginx -t && systemctl reload nginx

echo "=== [7/7] Running Health & Readiness Verification ==="
"$APP_DIR/deploy/scripts/healthcheck.sh"

echo "=== Deployment Completed Successfully ==="
supervisorctl status pdfflow:*
