#!/usr/bin/env bash
# PDFFlow Daily PostgreSQL Backup Script
# Performs logical dump with gzip compression and 14-day retention

set -euo pipefail

BACKUP_DIR="/var/backups/pdfflow/postgres"
DATE=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/pdfflow_db_${DATE}.sql.gz"
RETENTION_DAYS=14

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "Starting PostgreSQL backup: $BACKUP_FILE"

# Exclude ephemeral job files table data if desired, or backup full schema
pg_dump -U postgres -h 127.0.0.1 pdfflow | gzip > "$BACKUP_FILE"

chmod 600 "$BACKUP_FILE"
echo "Backup created successfully ($(du -h "$BACKUP_FILE" | cut -f1))"

# Prune backups older than retention period
find "$BACKUP_DIR" -type f -name "pdfflow_db_*.sql.gz" -mtime +"$RETENTION_DAYS" -exec rm -f {} \;
echo "Pruned backups older than $RETENTION_DAYS days."
