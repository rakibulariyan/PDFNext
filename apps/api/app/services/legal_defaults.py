import json
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from app.models.legal_document import LegalDocument, LegalDocumentRevision

DEFAULT_LEGAL_DOCUMENTS: List[Dict[str, Any]] = [
    {
        "slug": "privacy-policy",
        "title": "Privacy Policy",
        "description": (
            "How PDFNext collects, processes, and protects your information across browser-based and server-assisted PDF tools."
        ),
        "last_updated_label": "November 26, 2026",
        "sections": [
            {
                "id": "introduction-and-scope",
                "title": "1. Introduction and Scope",
                "paragraphs": [
                    "PDFNext is an online PDF productivity suite developed by BarakWebsoft ('[CONFIRM: Legal Entity Name]', 'we', 'us', or 'our'). This Privacy Policy explains how we handle information when you visit PDFNext, use our browser-based or server-assisted PDF tools, submit a support inquiry, or subscribe to a paid plan.",
                    "By using PDFNext, you acknowledge the practices described in this policy. This document is structured for review by a qualified legal professional prior to final publication.",
                ],
                "bullets": [],
            },
            {
                "id": "information-we-collect",
                "title": "2. Information We Collect",
                "paragraphs": [
                    "We collect only the information necessary to operate PDFNext, enforce security limits, and support user accounts:",
                ],
                "bullets": [
                    "Account Information: If you choose to register, we collect your name (optional), email address, and an Argon2id cryptographic hash of your password.",
                    "Billing Metadata: For Pro subscriptions processed through Razorpay, we store subscription IDs, payment statuses, and transaction amounts. We do not collect or store credit card, debit card, or banking credentials on our servers.",
                    "Technical & Security Metadata: For server-assisted jobs and rate-limiting, we process anonymized SHA-256 hashes of IP addresses and User-Agent strings rather than storing raw IP addresses where avoidable.",
                    "Guest Session Tokens: Anonymous guests using server tools receive an HttpOnly session cookie whose token is stored only as a SHA-256 hash.",
                ],
            },
            {
                "id": "contact-form-data",
                "title": "3. Personal Information and Contact Form Data",
                "paragraphs": [
                    "When you submit an inquiry through our Contact Us form, we collect your full name, email address, subject, inquiry type, optional related PDF tool, message content, and any optional file attachment you choose to upload (PDF, PNG, JPG, JPEG, or TXT up to 5 MB).",
                    "This information is stored in our support database solely to review, track, and respond to your request, and is never sold or shared for marketing.",
                ],
                "bullets": [],
            },
            {
                "id": "cookies-and-analytics",
                "title": "4. Cookies and Analytics",
                "paragraphs": [
                    "PDFNext uses strictly necessary HttpOnly, SameSite=Lax cookies (such as pdfflow_guest and pdfflow_session) to maintain guest job ownership, authentication sessions, and security states. We also store your Light/Dark theme preference in browser localStorage.",
                    "PDFNext does not use third-party advertising cookies and does not send document contents or sensitive filenames to analytics services.",
                ],
                "bullets": [],
            },
            {
                "id": "browser-vs-server-processing",
                "title": "5. PDF File Upload and Browser vs. Server Processing",
                "paragraphs": [
                    "PDFNext operates two distinct processing architectures, and each tool is labeled in the interface:",
                ],
                "bullets": [
                    "Browser-Based Tools (Local Processing): Merge PDF, Split PDF, Organize Pages, Watermark PDF, JPG / PNG to PDF, PDF to JPG, Page Numbers, Edit Metadata, and Edit & Redact PDF run locally inside your web browser using pdf-lib and PDF.js. Files used in these tools are processed in your device memory and are not uploaded to our servers.",
                    "Server-Assisted Tools: Compress PDF, Protect PDF, and Unlock PDF require specialized server binaries (Ghostscript and qpdf). When you use these tools, your file is transmitted over encrypted HTTPS to our server for processing.",
                ],
            },
            {
                "id": "temporary-storage-and-deletion",
                "title": "6. Temporary File Storage and Deletion Policies",
                "paragraphs": [
                    "For server-assisted tools, uploaded files and generated outputs are stored outside the public web root in an isolated temporary directory using randomized UUID filenames. Original filenames are kept only as metadata.",
                    "Guest and Free-tier server files are automatically purged by our cleanup service within a maximum of 60 minutes, or immediately when you click Delete Files Now. Registered Pro subscribers receive a 24-hour retention window for server jobs.",
                ],
                "bullets": [],
            },
            {
                "id": "data-security-practices",
                "title": "7. Data Security Practices",
                "paragraphs": [
                    "We apply defense-in-depth safeguards across our infrastructure, including HTTPS/TLS transit encryption, file signature (magic byte) verification, unprivileged worker execution, timeouts, Argon2id password hashing, role-based admin access with TOTP 2FA, and Fernet encryption for stored SMTP credentials.",
                    "No method of electronic transmission or storage is 100% immune from risk, and we cannot guarantee absolute security.",
                ],
                "bullets": [],
            },
            {
                "id": "third-party-services",
                "title": "8. Third-Party Services and Integrations",
                "paragraphs": [
                    "We rely on select third-party services to deliver core functionality:",
                ],
                "bullets": [
                    "Razorpay: Handles subscription billing and payment processing.",
                    "SMTP Email Provider: Dispatches transactional support confirmations and admin replies when configured.",
                    "Optional Client Integrations: Features such as Google Drive export (if initiated by you) interact directly with your chosen service under their respective privacy terms.",
                ],
            },
            {
                "id": "email-communications",
                "title": "9. Email Communications",
                "paragraphs": [
                    "If you submit a support ticket, we may send transactional emails confirming your submission, delivering support replies, or notifying you of ticket status updates. Delivery attempts are recorded in our notification logs. We do not send unsolicited marketing newsletters without consent.",
                ],
                "bullets": [],
            },
            {
                "id": "data-retention",
                "title": "10. Data Retention",
                "paragraphs": [
                    "Server-processed PDF files are retained for up to 60 minutes (guests/Free) or 24 hours (Pro). Account records, support tickets, and payment/tax records are retained as long as your account or support inquiry remains active or as required by applicable law ([CONFIRM: Specific Statutory Retention Periods]).",
                ],
                "bullets": [],
            },
            {
                "id": "user-rights",
                "title": "11. User Rights and Privacy Requests",
                "paragraphs": [
                    "Depending on your jurisdiction, you may request access to, correction of, or deletion of personal data associated with your account or support tickets. Applicable statutory frameworks (such as GDPR or India's DPDP Act) must be confirmed with legal counsel ([CONFIRM: Applicable Data Protection Jurisdictions & DPO Contact]).",
                ],
                "bullets": [],
            },
            {
                "id": "childrens-privacy",
                "title": "12. Children's Privacy",
                "paragraphs": [
                    "PDFNext is not directed to children under the age of 13 (or the applicable age of digital consent in your jurisdiction). We do not knowingly collect personal information from children.",
                ],
                "bullets": [],
            },
            {
                "id": "policy-updates",
                "title": "13. Policy Updates",
                "paragraphs": [
                    "We may update this Privacy Policy from time to time to reflect changes in our tools, infrastructure, or legal obligations. When we do, we will revise the 'Last Updated' date at the top of this page.",
                ],
                "bullets": [],
            },
            {
                "id": "contact-information",
                "title": "14. Contact Information",
                "paragraphs": [
                    "For privacy questions or data requests, please contact us through our Contact Us page (/contact) or via [CONFIRM: Official Support / Privacy Email Address] and [CONFIRM: Registered Business Address].",
                ],
                "bullets": [],
            },
        ],
    },
    {
        "slug": "terms-of-service",
        "title": "Terms of Service",
        "description": (
            "The rules, responsibilities, and service terms governing your use of PDFNext's PDF tools and optional subscriptions."
        ),
        "last_updated_label": "November 26, 2026",
        "sections": [
            {
                "id": "acceptance-of-terms",
                "title": "1. Acceptance of Terms",
                "paragraphs": [
                    "By accessing or using PDFNext, operated by BarakWebsoft ('[CONFIRM: Legal Entity Name]'), you agree to be bound by these Terms of Service. If you do not agree, please do not use PDFNext.",
                ],
                "bullets": [],
            },
            {
                "id": "description-of-services",
                "title": "2. Description of PDFNext Services",
                "paragraphs": [
                    "PDFNext provides online PDF utilities including browser-based tools (Merge, Split, Organize Pages, Watermark, JPG/PNG to PDF, PDF to JPG, Page Numbers, Edit Metadata, Edit & Redact PDF) and server-assisted tools (Compress PDF, Protect PDF, Unlock PDF), along with optional registered accounts and Pro Monthly subscriptions.",
                ],
                "bullets": [],
            },
            {
                "id": "user-eligibility",
                "title": "3. User Eligibility",
                "paragraphs": [
                    "You must be legally capable of entering into a binding agreement under applicable law ([CONFIRM: Minimum Age / Jurisdiction Requirements]) to create an account or purchase a subscription.",
                ],
                "bullets": [],
            },
            {
                "id": "permitted-and-prohibited-use",
                "title": "4. Permitted and Prohibited Use",
                "paragraphs": [
                    "You may use PDFNext for lawful personal, educational, or business document workflows. You agree not to:",
                ],
                "bullets": [
                    "Upload or process documents containing malware, exploit payloads, or unlawful material.",
                    "Attempt to bypass file size limits, rate limits, authentication checks, or server sandboxes.",
                    "Use Unlock PDF on documents for which you do not hold the valid owner password or legal authorization.",
                    "Launch automated scraping, denial-of-service, or abusive volumetric traffic against our APIs.",
                ],
            },
            {
                "id": "content-ownership",
                "title": "5. User Responsibilities and Content Ownership",
                "paragraphs": [
                    "You retain full ownership and intellectual property rights to any documents you process using PDFNext. You are solely responsible for ensuring you have the legal right to process, modify, or share those documents.",
                ],
                "bullets": [],
            },
            {
                "id": "intellectual-property",
                "title": "6. Intellectual Property Rights",
                "paragraphs": [
                    "All PDFNext branding, interface designs, source code, and documentation are the intellectual property of BarakWebsoft / [CONFIRM: Legal Entity Name], excluding open-source libraries used under their respective licenses.",
                ],
                "bullets": [],
            },
            {
                "id": "processing-limitations",
                "title": "7. PDF Processing Limitations",
                "paragraphs": [
                    "File size, file count, and execution limits apply to preserve service stability (e.g., 50 MB for most browser tools, 40 MB Free / 200 MB Pro for server tools). Scanned PDFs cannot be edited as selectable text because OCR is not included in the current version. Complex or non-standard PDFs may experience font fallback or layout differences.",
                ],
                "bullets": [],
            },
            {
                "id": "service-availability",
                "title": "8. Service Availability and Maintenance",
                "paragraphs": [
                    "We strive to keep PDFNext reliable, but we do not guarantee uninterrupted uptime. We may perform scheduled maintenance, apply security updates, or temporarily limit server tools when needed.",
                ],
                "bullets": [],
            },
            {
                "id": "third-party-services",
                "title": "9. Third-Party Services",
                "paragraphs": [
                    "Payments are processed by Razorpay. Use of third-party services is subject to their own terms and privacy policies.",
                ],
                "bullets": [],
            },
            {
                "id": "account-responsibilities",
                "title": "10. Account Responsibilities",
                "paragraphs": [
                    "Basic tools do not require an account. If you register an account, you are responsible for maintaining the confidentiality of your password and all activity under your account.",
                ],
                "bullets": [],
            },
            {
                "id": "payments-and-subscriptions",
                "title": "11. Payments and Subscriptions",
                "paragraphs": [
                    "PDFNext offers a Free tier (â‚¹0) and a Pro Monthly subscription (â‚¹499/month) billed via Razorpay. Subscriptions renew monthly until cancelled from your Account page. Paid entitlements are activated only after server-verified payment confirmation.",
                ],
                "bullets": [],
            },
            {
                "id": "disclaimer-of-warranties",
                "title": "12. Disclaimer of Warranties",
                "paragraphs": [
                    "PDFNext is provided on an 'AS IS' and 'AS AVAILABLE' basis without warranties of any kind, express or implied, including fitness for a particular purpose or error-free document conversion.",
                ],
                "bullets": [],
            },
            {
                "id": "limitation-of-liability",
                "title": "13. Limitation of Liability",
                "paragraphs": [
                    "To the maximum extent permitted by law, PDFNext and BarakWebsoft shall not be liable for any indirect, incidental, special, or consequential damages, or loss of data arising from your use of the service ([CONFIRM: Liability Cap Language with Legal Counsel]).",
                ],
                "bullets": [],
            },
            {
                "id": "suspension-and-termination",
                "title": "14. Suspension and Termination",
                "paragraphs": [
                    "We may suspend or terminate accounts or access that violate these Terms, abuse server resources, or engage in fraudulent activity.",
                ],
                "bullets": [],
            },
            {
                "id": "changes-to-terms",
                "title": "15. Changes to Services and Terms",
                "paragraphs": [
                    "We may modify or discontinue features and update these Terms from time to time. Continued use after updates constitutes acceptance of the revised Terms.",
                ],
                "bullets": [],
            },
            {
                "id": "governing-law",
                "title": "16. Governing Law and Dispute Resolution",
                "paragraphs": [
                    "These Terms shall be governed by the laws of [CONFIRM: Governing Jurisdiction, e.g., India / State of Assam], without regard to conflict-of-law principles. Disputes shall be subject to the exclusive jurisdiction of courts in [CONFIRM: City / Venue].",
                ],
                "bullets": [],
            },
            {
                "id": "contact-information",
                "title": "17. Contact Information",
                "paragraphs": [
                    "Questions about these Terms may be submitted via our Contact Us page (/contact) or sent to [CONFIRM: Official Legal / Support Email].",
                ],
                "bullets": [],
            },
        ],
    },
    {
        "slug": "refund-policy",
        "title": "Refund Policy",
        "description": (
            "Clear guidelines on PDFNext Pro Monthly subscription cancellations, billing issues, and refund requests via Razorpay."
        ),
        "last_updated_label": "November 26, 2026",
        "sections": [
            {
                "id": "introduction",
                "title": "1. Introduction",
                "paragraphs": [
                    "This Refund Policy explains how cancellations and refund requests are handled for paid subscriptions on PDFNext, operated by BarakWebsoft ('[CONFIRM: Legal Entity Name]'). All paid plans are currently billed in INR via Razorpay.",
                ],
                "bullets": [],
            },
            {
                "id": "products-and-services",
                "title": "2. Products and Services Covered",
                "paragraphs": [
                    "PDFNext's basic browser tools and limited server tools are available free of charge (â‚¹0) without registration. Paid billing currently applies only to the PDFNext Pro Monthly subscription (â‚¹499/month). One-time purchases and annual plans are not currently offered.",
                ],
                "bullets": [],
            },
            {
                "id": "subscription-cancellations",
                "title": "3. Subscription Cancellations & Refund Eligibility",
                "paragraphs": [
                    "You can cancel your Pro Monthly subscription at any time with one click from your Account page (/account). Upon cancellation, you will not be billed for future cycles, and your Pro entitlements remain active until the end of your current billing period.",
                    "Because Pro entitlements are provisioned immediately upon payment confirmation, general partial-month or post-usage refund rules must be confirmed prior to publication ([CONFIRM: Refund Eligibility Window / Conditions with Legal Counsel]).",
                ],
                "bullets": [],
            },
            {
                "id": "duplicate-failed-unauthorized",
                "title": "4. Duplicate, Failed, and Unauthorized Transactions",
                "paragraphs": [
                    "We will investigate and resolve billing errors promptly:",
                ],
                "bullets": [
                    "Duplicate Payments: If you were accidentally charged more than once for the same billing cycle, the duplicate charge is eligible for a full refund upon verification.",
                    "Failed Transactions: If funds were debited from your bank/card but the subscription was not activated due to a gateway failure, Razorpay typically auto-reverses the amount, or we will assist in reconciling it.",
                    "Unauthorized Transactions: If you believe a charge was made without your authorization, contact us immediately so we can investigate alongside Razorpay.",
                ],
            },
            {
                "id": "non-refundable-circumstances",
                "title": "5. Non-Refundable Services and Circumstances",
                "paragraphs": [
                    "Free-tier usage has no charges and is not applicable for refunds. Accounts terminated for violating our Terms of Service (such as abuse or fraudulent activity) are not eligible for refunds ([CONFIRM: Additional Non-Refundable Clauses with Legal Counsel]).",
                ],
                "bullets": [],
            },
            {
                "id": "refund-request-procedure",
                "title": "6. How to Request a Refund",
                "paragraphs": [
                    "PDFNext does not currently offer automated self-serve refunds. To request a refund, please submit a ticket on our Contact Us page (/contact) under the 'Billing & Pricing' inquiry type and include:",
                ],
                "bullets": [
                    "The email address registered to your PDFNext account.",
                    "Your Razorpay Payment ID or Subscription ID (visible in your Account payment history).",
                    "The transaction date, amount, and a brief explanation of the issue.",
                ],
            },
            {
                "id": "review-and-timelines",
                "title": "7. Review Process and Processing Timelines",
                "paragraphs": [
                    "Once we receive your request, our team will verify the transaction against our Razorpay payment records and notify you of the decision.",
                    "Approved refunds are initiated through Razorpay to your original payment method. Actual credit timing depends on Razorpay, your card network, and your issuing bank ([CONFIRM: Exact Bank/Gateway Settlement Window]).",
                ],
                "bullets": [],
            },
            {
                "id": "contact-information",
                "title": "8. Contact Information",
                "paragraphs": [
                    "For billing or refund inquiries, please reach out via our Contact Us page (/contact) or [CONFIRM: Official Billing Support Email].",
                ],
                "bullets": [],
            },
        ],
    },
]


def ensure_default_legal_documents(db: Session) -> None:
    """Seeds the 3 default legal documents and initial v1 revisions if missing."""
    existing_slugs = {row[0] for row in db.query(LegalDocument.slug).all()}
    added = False
    for doc_data in DEFAULT_LEGAL_DOCUMENTS:
        if doc_data["slug"] not in existing_slugs:
            sections_str = json.dumps(doc_data["sections"], ensure_ascii=False)
            doc = LegalDocument(
                slug=doc_data["slug"],
                title=doc_data["title"],
                description=doc_data["description"],
                last_updated_label=doc_data["last_updated_label"],
                sections_json=sections_str,
                is_published=True,
                version=1,
            )
            db.add(doc)
            db.flush()
            rev = LegalDocumentRevision(
                document_id=doc.id,
                version=1,
                title=doc.title,
                description=doc.description,
                last_updated_label=doc.last_updated_label,
                sections_json=sections_str,
                is_published=True,
                change_note="Initial structured legal document",
            )
            db.add(rev)
            added = True
    if added:
        db.commit()
