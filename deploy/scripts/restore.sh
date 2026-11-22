#!/usr/bin/env bash
# PDFFlow Database Restore Script
# Restores compressed logical PostgreSQL dump into production database

set -euo pipefail

if [ $# -lt 1 ]; then
    echo "Usage: $0 <path_to_backup_file.sql.gz>"
    echo "Example: $0 /var/backups/pdfflow/postgres/pdfflow_db_20261122_000000.sql.gz"
    exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "Error: Backup file $BACKUP_FILE does not exist or is not readable."
    exit 1
fi

echo "=================================================="
echo "PDFFlow Production Database Restore"
echo "=================================================="
echo "Target backup: $BACKUP_FILE"
echo "Target DB:     pdfflow @ 127.0.0.1:5432"
echo "=================================================="

echo "Stopping API and background workers during restore..."
supervisorctl stop pdfflow:pdfflow-api pdfflow:pdfflow-worker || true

echo "Restoring database schema and records..."
gzip -dc "$BACKUP_FILE" | psql -U postgres -h 127.0.0.1 pdfflow

echo "Restarting services..."
supervisorctl start pdfflow:pdfflow-api pdfflow:pdfflow-worker

echo "Verifying service readiness..."
/var/www/pdfflow/deploy/scripts/healthcheck.sh

echo "Database restore completed successfully!"
