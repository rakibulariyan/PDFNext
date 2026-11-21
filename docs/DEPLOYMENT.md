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
1. Provision OS and patch packages.
2. Configure non-root deploy user and SSH keys.
3. Configure firewall.
4. Install aaPanel and Nginx.
5. Install supported Node.js and Python runtime.
6. Install PostgreSQL and Redis, bind locally.
7. Create database/user with least privilege.
8. Create private storage directories and ownership.
9. Deploy code from Git.
10. Install dependencies in isolated environments.
11. Configure environment files.
12. Run Alembic migrations.
13. Build frontend.
14. Configure Supervisor.
15. Configure Nginx and SSL.
16. Verify health/readiness endpoints.
17. Verify upload, processing, download and cleanup.
18. Verify backup and restore.

## 8. Backups and recovery
- Daily PostgreSQL logical backup.
- Offsite encrypted backup.
- Retain 14 daily and 8 weekly copies as an initial policy.
- Back up deployment configuration and migration history.
- Do not back up ephemeral uploaded PDFs.
- Test restore regularly.
- Document recovery steps and expected recovery time.

## 9. Resource controls
- One worker initially.
- No heavy OCR/Office/Chromium tasks.
- Monitor RAM, swap, disk, CPU and queue depth.
- Configure process/subprocess timeouts.
- Reject new heavy jobs when resource thresholds are exceeded.
- Keep disk headroom for temporary files and database operations.
