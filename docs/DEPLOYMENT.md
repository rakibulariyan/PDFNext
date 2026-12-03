# PDFFlow Production Deployment — aaPanel

Target: Ubuntu 24.04 LTS, 2 vCPU / 4 GB RAM. Production MVP uses host-managed services, not Docker.

## 1. Directory layout
- Application: `/var/www/pdfflow`
- Secrets: `/etc/pdfflow`
- Private temporary storage: `/var/lib/pdfflow`
- Logs: journald/Supervisor and controlled application logs
- Backups: offsite object storage

Set restrictive ownership and permissions. The web server must not serve `/var/lib/pdfflow`.

## 2. Services
- Nginx via aaPanel.
- Next.js on `127.0.0.1:3000`.
- FastAPI on `127.0.0.1:8000`.
- PostgreSQL local-only.
- Redis local-only.
- RQ worker via Supervisor.
- Cleanup process via cron/systemd timer or supervised scheduler.

## 3. Supervisor programs
Create independent programs for:
- pdfflow-web
- pdfflow-api
- pdfflow-worker
- pdfflow-cleanup (only if implemented as a long-running process; otherwise schedule it)

Use a dedicated non-root application user. Configure autostart, autorestart, stop signals, log rotation and working directories.

## 4. Nginx
- Public ports 80 and 443 only.
- Redirect HTTP to HTTPS.
- Proxy `/` to Next.js.
- Proxy `/api/` to FastAPI.
- Set upload limits aligned with application limits.
- Configure streaming and request buffering deliberately.
- Configure SSE response buffering off for job event endpoint.
- Add HSTS, CSP, X-Content-Type-Options, Referrer-Policy and suitable frame policy.
- Rate-limit auth and upload endpoints.
- Do not create a public alias for temporary storage.

## 5. Firewall
Allow only:
- SSH from trusted sources where practical.
- HTTP 80.
- HTTPS 443.
Keep PostgreSQL 5432 and Redis 6379 inaccessible from public networks. Do not disable SSH access before verifying key login in a second session.

## 6. Environment
Keep production environment files under `/etc/pdfflow` with restrictive permissions. Do not place secrets in Git, frontend public variables, web root or logs.

Required configuration includes:
- DATABASE_URL
- REDIS_URL
- SESSION_SECRET
- GUEST_TOKEN_SECRET
- APP_ORIGIN
- RAZORPAY_KEY_ID
- RAZORPAY_KEY_SECRET
- RAZORPAY_WEBHOOK_SECRET
- STORAGE_ROOT

## 7. Deployment sequence
1. Provision OS (Ubuntu 24.04 LTS) and patch packages (`apt update && apt upgrade -y`).
2. Configure non-root deploy user (`www`) and SSH keys.
3. Configure firewall (`ufw allow OpenSSH`, `ufw allow 'Nginx Full'`, `ufw enable`).
4. Install aaPanel and Nginx.
5. Install Node.js 20.x LTS and Python 3.12+ runtimes.
6. Install PostgreSQL and Redis, bind strictly to `127.0.0.1`.
7. Install required OS-level PDF, Office, Browser, and OCR binaries (Ubuntu 24.04 LTS):
   ```bash
   sudo apt-get update && sudo apt-get install -y \
     qpdf \
     tesseract-ocr tesseract-ocr-eng ocrmypdf unpaper \
     libreoffice-writer libreoffice-calc libreoffice-impress \
     chromium fonts-liberation fonts-dejavu-core \
     fonts-noto-core fonts-crosextra-carlito fonts-crosextra-caladea
   ```
   Optional Microsoft core fonts (if `multiverse` is enabled on Ubuntu 24.04) for exact Arial/Times/Courier metric parity in LibreOffice:
   ```bash
   sudo add-apt-repository -y multiverse && sudo apt-get update && \
     echo ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true | sudo debconf-set-selections && \
     sudo apt-get install -y ttf-mscorefonts-installer && sudo fc-cache -fv
   ```
   Optional additional Tesseract language packs (only languages installed on the server are shown in the OCR PDF tool):
   ```bash
   sudo apt-get install -y \
     tesseract-ocr-spa tesseract-ocr-fra tesseract-ocr-deu \
     tesseract-ocr-ita tesseract-ocr-por tesseract-ocr-hin \
     tesseract-ocr-ben tesseract-ocr-ara
   ```
   - `qpdf`: PDF repair, encryption/decryption, and compression optimization.
   - `libreoffice-writer`, `libreoffice-calc`, `libreoffice-impress`: High-fidelity Word, Excel (`.xlsx`/`.xls`/`.csv`), and PowerPoint (`.pptx`/`.ppt`) to PDF conversion.
   - `chromium` + `fonts-liberation`: Headless Chromium rendering for HTML-to-PDF (modern CSS Flexbox/Grid, SVG, JS, and public webpage URLs).
   - `tesseract-ocr`, `ocrmypdf`, `unpaper`: Standard (Free) and Advanced (Pro) OCR PDF processing with deskewing, noise cleanup, and searchable text-layer embedding.
8. Install application Python and Node.js dependencies:
   - Backend (`apps/api`): create `.venv` and run `pip install -r requirements.txt` (includes FastAPI, SQLAlchemy 2.x, Alembic, RQ, `pypdf`, `pdfplumber`, `pypdfium2`, `python-docx`, `python-pptx`, `openpyxl`, `reportlab`, `xhtml2pdf`, `pillow`).
   - Frontend (`apps/web`): run `npm ci && npm run build`.
9. Create database `pdfflow` and dedicated user with least privilege.
10. Create private storage directories (`/var/lib/pdfflow/storage/tmp`) with `0700` permissions owned by `www:www`.
11. Clone repository to `/var/www/pdfflow`.
12. Copy production environment template `deploy/env.production.example` to `/etc/pdfflow/pdfflow.env` and configure live secrets (`chmod 600 /etc/pdfflow/pdfflow.env`).
13. Run automated deployment script:
   ```bash
   sudo /var/www/pdfflow/deploy/scripts/deploy.sh
   ```
14. Verify all services and endpoints using the readiness checker:
   ```bash
   sudo /var/www/pdfflow/deploy/scripts/healthcheck.sh
   ```

## 8. Backups and recovery
- **Automated Daily Backup:**
  Configured via cron job executing daily at 02:00 AM UTC:
  ```bash
  0 2 * * * /var/www/pdfflow/deploy/scripts/backup.sh >> /var/log/pdfflow-backup.log 2>&1
  ```
- **Retention:**
  14-day automatic rolling retention with encrypted offsite archiving.
- **Disaster Recovery Restore:**
  To restore the database from a compressed backup:
  ```bash
  sudo /var/www/pdfflow/deploy/scripts/restore.sh /var/backups/pdfflow/postgres/pdfflow_db_YYYYMMDD_HHMMSS.sql.gz
  ```
- Do not back up ephemeral uploaded PDFs in `/var/lib/pdfflow/storage/tmp`; only database records, migration history, and configs are archived.

## 9. Resource controls
- Run 1–2 bounded RQ workers initially on a 4 GB RAM VPS.
- Configure explicit subprocess timeouts (120–180s) for `libreoffice`, `chromium`, and `ocrmypdf` / `tesseract` and terminate subprocess trees on timeout.
- Monitor RAM, swap, disk, CPU, and Redis queue depth.
- Reject oversized/excessive-page jobs at upload/job creation before worker dispatch.
- Keep disk headroom for temporary files and database operations.
