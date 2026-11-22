#!/usr/bin/env bash
# PDFFlow Production Health & Readiness Verification Script
# Target: Ubuntu 24.04 LTS (aaPanel / Supervisor / Nginx)

set -euo pipefail

echo "=================================================="
echo "PDFFlow Production Health & Readiness Verification"
echo "=================================================="

# 1. Verify Nginx Configuration
echo -n "[1/7] Testing Nginx configuration... "
if nginx -t > /dev/null 2>&1; then
    echo "OK"
else
    echo "FAILED"
    nginx -t
    exit 1
fi

# 2. Verify Supervisor Process Group State
echo -n "[2/7] Checking Supervisor process states... "
if supervisorctl status pdfflow:* | grep -q "FATAL\|BACKOFF\|STOPPED"; then
    echo "FAILED: One or more processes are in a failed state:"
    supervisorctl status pdfflow:*
    exit 1
fi
echo "OK"

# 3. Verify FastAPI Backend Health
echo -n "[3/7] Checking FastAPI root health (http://127.0.0.1:8000/health)... "
API_ROOT_RES=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health || echo "000")
if [ "$API_ROOT_RES" -eq 200 ]; then
    echo "OK (HTTP 200)"
else
    echo "FAILED (HTTP $API_ROOT_RES)"
    exit 1
fi

# 4. Verify FastAPI API v1 Health
echo -n "[4/7] Checking FastAPI v1 health (http://127.0.0.1:8000/api/v1/health)... "
API_V1_RES=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/api/v1/health || echo "000")
if [ "$API_V1_RES" -eq 200 ]; then
    echo "OK (HTTP 200)"
else
    echo "FAILED (HTTP $API_V1_RES)"
    exit 1
fi

# 5. Verify Next.js Web Frontend Health
echo -n "[5/7] Checking Next.js web health (http://127.0.0.1:3000/health)... "
WEB_RES=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/health || echo "000")
if [ "$WEB_RES" -eq 200 ]; then
    echo "OK (HTTP 200)"
else
    echo "FAILED (HTTP $WEB_RES)"
    exit 1
fi

# 6. Verify Systemd Cleanup Timer
echo -n "[6/7] Checking pdfflow-cleanup.timer status... "
if systemctl is-active --quiet pdfflow-cleanup.timer; then
    echo "OK (active)"
else
    echo "WARNING: pdfflow-cleanup.timer is not active. Enable with: systemctl enable --now pdfflow-cleanup.timer"
fi

# 7. Verify Private Storage Security
echo -n "[7/7] Verifying private storage permissions (/var/lib/pdfflow/storage/tmp)... "
STORAGE_DIR="/var/lib/pdfflow/storage/tmp"
if [ -d "$STORAGE_DIR" ]; then
    PERMS=$(stat -c "%a" "$STORAGE_DIR")
    if [ "$PERMS" -eq 700 ]; then
        echo "OK (drwx------, restrictive)"
    else
        echo "WARNING: Expected 700 permissions on $STORAGE_DIR, found $PERMS"
    fi
else
    echo "WARNING: Storage directory $STORAGE_DIR does not exist yet."
fi

echo "=================================================="
echo "All PDFFlow production services verified HEALTHY!"
echo "=================================================="
