"""
Safe production Razorpay reconciliation script.

Usage (dry-run — prints proposed changes, writes nothing):
    cd apps/api
    .venv/bin/python scripts/reconcile_razorpay_payments.py

Apply verified Razorpay updates to PostgreSQL:
    .venv/bin/python scripts/reconcile_razorpay_payments.py --apply

Guarantees:
- Never fabricates payment IDs or marks unpaid orders captured.
- Never deletes any database records.
- Prints a read-only inventory of any mock records (sub_mock_* / order_mock_*).
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import SessionLocal
from app.models.monetization import Coupon
from app.models.payment import Payment
from app.models.subscription import Subscription
from app.services.billing_sync import compute_billing_summary, reconcile_payment_with_razorpay
from app.services.razorpay import fetch_razorpay_order_payments, fetch_razorpay_payment


def main():
    parser = argparse.ArgumentParser(description="Reconcile PDFNext payments with Razorpay API.")
    parser.add_argument("--apply", action="store_true", help="Commit verified changes to PostgreSQL.")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        print("=== PDFNext Razorpay Reconciliation Report ===")
        print(f"Mode: {'APPLY (WRITING TO DB)' if args.apply else 'DRY-RUN (READ-ONLY)'}\n")

        # 1. Inventory any mock records (never auto-deleted)
        mock_subs = db.query(Subscription).filter(Subscription.provider_subscription_id.like("%mock%")).all()
        mock_pays = db.query(Payment).filter(
            (Payment.provider_order_id.like("%mock%")) | (Payment.provider_payment_id.like("%mock%"))
        ).all()
        print(f"Mock subscriptions found: {len(mock_subs)}")
        for s in mock_subs:
            print(f"  - sub id={s.id} provider_id={s.provider_subscription_id} status={s.status}")
        print(f"Mock payments found: {len(mock_pays)}")
        for p in mock_pays:
            print(f"  - pay id={p.id} order={p.provider_order_id} pay={p.provider_payment_id} status={p.status}")
        print()

        # 2. Check all live Razorpay payments that are not yet refunded/reconciled
        live_payments = (
            db.query(Payment)
            .filter(Payment.provider == "razorpay")
            .order_by(Payment.created_at.desc())
            .all()
        )
        print(f"Total Razorpay payment rows inspected: {len(live_payments)}")
        for p in live_payments:
            oid = p.provider_order_id or ""
            pid = p.provider_payment_id or ""
            if "mock" in oid or "mock" in pid:
                continue
            if not oid and not pid:
                continue
            try:
                if args.apply:
                    res = reconcile_payment_with_razorpay(db, p)
                    print(f"  [APPLIED] pay={p.id} order={oid} -> {res}")
                else:
                    rzp = None
                    if pid:
                        rzp = fetch_razorpay_payment(pid)
                    elif oid:
                        items = fetch_razorpay_order_payments(oid)
                        rzp = next((i for i in items if i.get("status") == "captured"), items[-1] if items else None)
                    if rzp:
                        print(
                            f"  [DRY-RUN] pay={p.id} order={oid} "
                            f"local_status={p.status} local_amt={p.amount_minor} "
                            f"| rzp_id={rzp.get('id')} rzp_status={rzp.get('status')} "
                            f"rzp_amt={rzp.get('amount')} method={rzp.get('method')}"
                        )
                    else:
                        print(f"  [DRY-RUN] pay={p.id} order={oid} local_status={p.status} -> no attempts in Razorpay")
            except Exception as exc:
                print(f"  [ERROR] pay={p.id} order={oid}: {exc}")

        print("\n=== Coupons ===")
        for c in db.query(Coupon).order_by(Coupon.code.asc()).all():
            print(f"  - {c.code}: type={c.discount_type} value={c.discount_value} redemptions={c.redemption_count}")

        print("\n=== Revenue Summary (Captured Only) ===")
        for k, v in compute_billing_summary(db).items():
            print(f"  {k}: {v}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
