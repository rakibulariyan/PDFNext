import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — PDFFlow",
  description: "Read how PDFFlow protects your privacy with zero-upload client tools and 60-minute automatic file deletion.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="container max-w-3xl py-12 space-y-8 text-foreground">
      <div className="space-y-2 border-b pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Privacy policy</h1>
        <p className="text-xs text-muted-foreground">Last updated: November 21, 2026</p>
      </div>

      <div className="space-y-6 text-xs sm:text-sm leading-relaxed text-muted-foreground">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-foreground">1. Core privacy principles</h2>
          <p>
            At PDFFlow, your privacy is our foundational product principle. Unlike traditional online converters, we do not monetize your documents or harvest sensitive document content. We adhere strictly to two processing models:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Browser-Capable Tools (Zero-Upload):</strong> Tools such as Merge, Split, Organize, Watermark, and Page Numbers run 100% locally on your device via WebAssembly and HTML5. Your documents never leave your browser or transmit over the network.
            </li>
            <li>
              <strong>Server-Assisted Tools:</strong> Tools requiring specialized binary engines (such as Compression, Password Protection, and Decryption) transmit your files through encrypted HTTPS to an ephemeral processing server.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">2. Ephemeral Storage and Automated Scrubbing</h2>
          <p>
            Files uploaded for server-assisted operations are stored outside the public web root in a secured private directory with restricted operating system permissions.
          </p>
          <p>
            Guest files are purged immediately upon user request or permanently destroyed by our automated scrubbing daemon within a strict maximum of <strong>60 minutes</strong>. Registered Pro users benefit from 24-hour retention. We never retain residual copies or document contents in backups.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">3. Information We Collect</h2>
          <p>We collect minimal operational metadata:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Account Holders:</strong> Email address, hashed password (Argon2id), and subscription records.</li>
            <li><strong>Payment Records:</strong> Payment IDs, transaction status, and invoice amounts handled securely via Razorpay. We never store credit or debit card details on our servers.</li>
            <li><strong>Technical Metadata:</strong> Anonymized SHA-256 IP hashes and User-Agent hashes for security rate-limiting and abuse prevention.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">4. Cookies and Security</h2>
          <p>
            We use strictly necessary <code>HttpOnly</code>, <code>SameSite=Lax</code> session cookies (<code>pdfflow_guest</code> and <code>pdfflow_session</code>) to maintain security states and job ownership. We do not use third-party tracking or advertising cookies.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">5. Contact and Data Rights</h2>
          <p>
            You have the right to inspect, export, or delete your account credentials at any time. For privacy inquiries or data requests, contact us at <a href="mailto:privacy@pdfflow.com" className="text-primary hover:underline">privacy@pdfflow.com</a>.
          </p>
        </section>
      </div>
    </div>
  );
}
