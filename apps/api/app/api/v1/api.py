from fastapi import APIRouter
from app.api.v1.endpoints import (
    health,
    guest,
    uploads,
    jobs,
    auth,
    plans,
    billing,
    webhooks,
    admin,
    contact,
    admin_support,
    legal,
    quota,
    coupons,
    marketing,
    admin_monetization,
    email_hub,
)

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(admin.router, prefix="/admin", tags=["Admin"])
api_router.include_router(admin_support.router, prefix="/admin/support", tags=["Admin Support"])
api_router.include_router(legal.admin_router, prefix="/admin/legal", tags=["Admin Legal"])
api_router.include_router(legal.public_router, prefix="/legal", tags=["Legal"])
api_router.include_router(contact.router, prefix="/contact", tags=["Contact"])
api_router.include_router(plans.router, prefix="/plans", tags=["Plans"])
api_router.include_router(billing.router, prefix="/billing", tags=["Billing"])
api_router.include_router(quota.router, prefix="/quota", tags=["Quota"])
api_router.include_router(coupons.router, prefix="/coupons", tags=["Coupons"])
api_router.include_router(marketing.router, prefix="/marketing", tags=["Marketing"])
api_router.include_router(email_hub.public_router, prefix="/email", tags=["Email"])
api_router.include_router(admin_monetization.router, prefix="/admin", tags=["Admin Monetization"])
api_router.include_router(email_hub.admin_router, prefix="/admin/email", tags=["Admin Email"])
api_router.include_router(webhooks.router, prefix="/webhooks", tags=["Webhooks"])
api_router.include_router(guest.router, prefix="/guest", tags=["Guest Session"])
api_router.include_router(uploads.router, prefix="/uploads", tags=["Uploads"])
api_router.include_router(jobs.router, prefix="/jobs", tags=["Jobs"])
