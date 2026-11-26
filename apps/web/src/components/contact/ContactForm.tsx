"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  Paperclip,
  X,
  Ticket,
} from "lucide-react";
import { TOOLS } from "@/config/tools";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

const INQUIRY_TYPES = [
  "General Inquiry",
  "Technical Support",
  "Bug Report",
  "Feature Request",
  "Billing & Pricing",
  "Business Inquiry",
  "Other",
] as const;

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".txt"];

interface SubmitResult {
  ticket_number: string;
  status: string;
  message: string;
  created_at: string;
}

export function ContactForm() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [inquiryType, setInquiryType] = useState<string>("General Inquiry");
  const [relatedTool, setRelatedTool] = useState<string>("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot
  const [attachment, setAttachment] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmitResult | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setAttachment(null);
      return;
    }

    const lower = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasValidExt) {
      setError("Allowed attachment formats: PDF, PNG, JPG, JPEG, or TXT.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError("Attachment must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }
    setAttachment(file);
  };

  const handleRemoveFile = () => {
    setAttachment(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleReset = () => {
    setFullName("");
    setEmail("");
    setSubject("");
    setInquiryType("General Inquiry");
    setRelatedTool("");
    setMessage("");
    setWebsite("");
    handleRemoveFile();
    setError(null);
    setSubmitted(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (subject.trim().length < 2) {
      setError("Please enter a subject (at least 2 characters).");
      return;
    }
    if (message.trim().length < 10) {
      setError("Please provide a message of at least 10 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("full_name", fullName.trim());
      formData.append("email", email.trim());
      formData.append("subject", subject.trim());
      formData.append("inquiry_type", inquiryType);
      formData.append("message", message.trim());
      if (relatedTool) formData.append("related_tool", relatedTool);
      if (website) formData.append("website", website);
      if (attachment) formData.append("attachment", attachment);

      const res = await fetch("/api/v1/contact", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data?.detail?.error?.message ||
          data?.detail ||
          "Unable to send your message right now. Please try again.";
        throw new Error(typeof msg === "string" ? msg : "Submission failed.");
      }

      setSubmitted(data as SubmitResult);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send your message right now. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <Card className="border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 shadow-card-elevation dark:shadow-sm">
        <CardContent className="py-10 sm:py-12 px-6 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="size-7" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl font-bold text-[#161616] dark:text-white">
              Message Received
            </h2>
            <p className="text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
              Thank you, <strong className="text-[#161616] dark:text-white">{fullName}</strong>. Your inquiry has been saved and assigned a support ticket reference.
            </p>
          </div>
          <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/20 text-[#2563EB] dark:text-blue-400 font-mono text-sm font-semibold">
            <Ticket className="size-4" />
            <span>Ticket: {submitted.ticket_number}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Please keep this ticket number for your records.
          </p>
          <div className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleReset}
              className="text-xs font-semibold"
            >
              Send another message
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 shadow-card-elevation dark:shadow-sm">
      <CardHeader className="pb-4 border-b border-slate-100 dark:border-white/[0.06]">
        <CardTitle className="text-lg font-bold text-[#161616] dark:text-white">
          Send us a message
        </CardTitle>
        <CardDescription className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
          Fields marked with <span className="text-red-500">*</span> are required.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="pt-6 space-y-5">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs sm:text-sm">{error}</AlertDescription>
            </Alert>
          )}

          {/* Honeypot field (hidden from real users) */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="contact-website">Website</label>
            <input
              id="contact-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="fullName" className="text-xs font-semibold">
                Full Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="fullName"
                required
                maxLength={150}
                placeholder="Jane Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold">
                Email Address <span className="text-red-500">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                required
                maxLength={255}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subject" className="text-xs font-semibold">
              Subject <span className="text-red-500">*</span>
            </Label>
            <Input
              id="subject"
              required
              maxLength={200}
              placeholder="Brief summary of your question or issue"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-10 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="inquiryType" className="text-xs font-semibold">
                Inquiry Type <span className="text-red-500">*</span>
              </Label>
              <select
                id="inquiryType"
                required
                value={inquiryType}
                onChange={(e) => setInquiryType(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                {INQUIRY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="relatedTool" className="text-xs font-semibold">
                Related PDF Tool <span className="text-slate-400 font-normal">(Optional)</span>
              </Label>
              <select
                id="relatedTool"
                value={relatedTool}
                onChange={(e) => setRelatedTool(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <option value="">None / General</option>
                {TOOLS.map((tool) => (
                  <option key={tool.slug} value={tool.name}>
                    {tool.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="message" className="text-xs font-semibold">
                Message <span className="text-red-500">*</span>
              </Label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {message.length} / 5000
              </span>
            </div>
            <textarea
              id="message"
              required
              minLength={10}
              maxLength={5000}
              rows={5}
              placeholder="Describe your question, feedback, or technical issue in detail..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="flex min-h-[130px] w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="attachment" className="text-xs font-semibold">
              Attachment <span className="text-slate-400 font-normal">(Optional · PDF, PNG, JPG, TXT · Max 5 MB)</span>
            </Label>
            <div className="flex items-center gap-3 flex-wrap">
              <input
                ref={fileInputRef}
                id="attachment"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={handleFileChange}
                className="sr-only"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs gap-2"
              >
                <Paperclip className="size-3.5" />
                <span>{attachment ? "Change file" : "Attach file"}</span>
              </Button>
              {attachment && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-surface-container text-xs text-[#161616] dark:text-slate-200 border border-slate-200 dark:border-white/10">
                  <span className="truncate max-w-[200px]">{attachment.name}</span>
                  <span className="text-slate-400 font-mono">
                    ({(attachment.size / 1024).toFixed(0)} KB)
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    aria-label="Remove attachment"
                    className="text-slate-400 hover:text-red-500 transition-colors"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Your message is stored securely and only used to respond to your inquiry.
            </p>
            <Button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto h-11 px-6 bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-sm gap-2 shadow-glow-blue"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  <span>Send Message</span>
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}
