"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AdminAuthBackdrop } from "@/components/admin/AdminAuthBackdrop";
import { PdfNextIcon } from "@/components/brand/PdfNextLogo";

type ResetView = "validating" | "invalid" | "form" | "success";

function AdminResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [view, setView] = useState<ResetView>("validating");
  const [invalidReason, setInvalidReason] = useState(
    "This password reset link is invalid or has expired."
  );

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    let active = true;
    async function validate() {
      if (!token || token.length < 16) {
        if (active) {
          setInvalidReason("No valid reset token was found in this link.");
          setView("invalid");
        }
        return;
      }

      try {
        const res = await fetch("/api/v1/admin/auth/reset-password/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (!res.ok || !data?.valid) {
          setInvalidReason(
            data?.message || "This password reset link is invalid or has expired."
          );
          setView("invalid");
          return;
        }
        setView("form");
      } catch {
        if (active) {
          setInvalidReason("Unable to verify this reset link right now. Please try again.");
          setView("invalid");
        }
      }
    }

    validate();
    return () => {
      active = false;
    };
  }, [token]);

  const rules = useMemo(
    () => [
      { label: "At least 8 characters", met: newPassword.length >= 8 },
      { label: "One uppercase letter", met: /[A-Z]/.test(newPassword) },
      { label: "One lowercase letter", met: /[a-z]/.test(newPassword) },
      { label: "One number", met: /\d/.test(newPassword) },
    ],
    [newPassword]
  );

  const strengthScore = rules.filter((r) => r.met).length;
  const allRulesMet = strengthScore === rules.length;

  const handleKeyModifier = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isLoading) return;
    setError(null);

    if (!allRulesMet) {
      setError("Please satisfy all password strength requirements below.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    submitLockRef.current = true;
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/admin/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token, new_password: newPassword }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = data.detail?.error?.code;
        if (code === "RESET_TOKEN_INVALID" || code === "RESET_TOKEN_EXPIRED") {
          setInvalidReason(
            data.detail?.error?.message || "This password reset link is invalid or has expired."
          );
          setView("invalid");
          return;
        }
        throw new Error(
          data.detail?.error?.message || "Unable to reset your password. Please try again."
        );
      }

      setNewPassword("");
      setConfirmPassword("");
      setView("success");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Unable to reset your password. Please try again."
      );
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center px-4 py-10 sm:py-14">
      <AdminAuthBackdrop />

      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20">
        <ThemeToggle className="admin-auth-card rounded-xl" />
      </div>

      <main className="relative z-10 w-full max-w-[440px] flex flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link
            href="/"
            aria-label="PDFNext home"
            className="rounded-2xl p-1 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <PdfNextIcon size="lg" theme="auto" />
          </Link>

          <div className="flex flex-col items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/25 dark:border-cyan-400/25 bg-blue-500/10 dark:bg-cyan-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1D4ED8] dark:text-[#67E8F9]">
              <ShieldCheck className="size-3.5" />
              PDFNext Administration
            </span>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {view === "validating" && "Verifying Reset Link"}
              {view === "invalid" && "Reset Link Unavailable"}
              {view === "form" && "Set New Password"}
              {view === "success" && "Password Updated"}
            </h1>
            <p className="max-w-sm text-xs sm:text-[13px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              {view === "validating" && "Checking the security token for your administrator account..."}
              {view === "invalid" && invalidReason}
              {view === "form" &&
                "Choose a strong new password. All existing sessions will be signed out."}
              {view === "success" &&
                "Your administrator password has been updated and previous sessions were revoked."}
            </p>
          </div>
        </div>

        <section className="admin-auth-card rounded-[22px] p-6 sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/60 dark:via-cyan-300/40 to-transparent"
          />

          {view === "validating" && (
            <div className="flex flex-col items-center gap-3 py-6">
              <Loader2 className="size-7 animate-spin text-[#2563EB] dark:text-[#38BDF8]" />
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Validating single-use token...
              </p>
            </div>
          )}

          {view === "invalid" && (
            <div className="flex flex-col items-center gap-4 text-center py-2">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/25">
                <ShieldAlert className="size-6" />
              </div>
              <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                For security, administrator reset links can only be used once and expire automatically. Request a new link to continue.
              </p>
              <div className="flex flex-col gap-2 w-full mt-1">
                <Button asChild className="admin-auth-btn h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30">
                  <Link href="/admin/login?view=forgot">Request New Reset Link</Link>
                </Button>
                <Button asChild variant="ghost" className="h-10 w-full rounded-xl text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  <Link href="/admin/login">Back to Admin Sign In</Link>
                </Button>
              </div>
            </div>
          )}

          {view === "form" && (
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              {error && (
                <Alert variant="destructive" className="rounded-xl border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300">
                  <AlertCircle className="size-4" />
                  <AlertDescription className="text-xs leading-relaxed">{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="admin-new-password" className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0]">
                  New Password
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                  <Input
                    id="admin-new-password"
                    type={showNew ? "text" : "password"}
                    placeholder="Create a strong password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    onKeyUp={handleKeyModifier}
                    onKeyDown={handleKeyModifier}
                    onBlur={() => setCapsLockOn(false)}
                    disabled={isLoading}
                    required
                    autoComplete="new-password"
                    className="h-11 pl-10 pr-11 rounded-xl bg-white/80 dark:bg-[#070E1C]/75 border-slate-300/80 dark:border-slate-600/45 text-sm text-[#0F172A] dark:text-[#F8FAFC] focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 dark:focus-visible:ring-[#38BDF8]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((p) => !p)}
                    aria-label={showNew ? "Hide new password" : "Show new password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
                  >
                    {showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                {/* Strength meter */}
                <div className="mt-1 flex gap-1.5" aria-hidden="true">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        strengthScore >= step
                          ? strengthScore === 4
                            ? "bg-emerald-500"
                            : strengthScore >= 3
                              ? "bg-sky-500"
                              : "bg-amber-500"
                          : "bg-slate-300/60 dark:bg-white/10"
                      }`}
                    />
                  ))}
                </div>
                <ul className="mt-1 grid grid-cols-2 gap-x-2 gap-y-1">
                  {rules.map((r) => (
                    <li
                      key={r.label}
                      className={`flex items-center gap-1.5 text-[11px] ${
                        r.met
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      <Check className={`size-3 shrink-0 ${r.met ? "opacity-100" : "opacity-30"}`} />
                      <span>{r.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="admin-confirm-password" className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0]">
                  Confirm New Password
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                  <Input
                    id="admin-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onKeyUp={handleKeyModifier}
                    onKeyDown={handleKeyModifier}
                    onBlur={() => setCapsLockOn(false)}
                    disabled={isLoading}
                    required
                    autoComplete="new-password"
                    className="h-11 pl-10 pr-11 rounded-xl bg-white/80 dark:bg-[#070E1C]/75 border-slate-300/80 dark:border-slate-600/45 text-sm text-[#0F172A] dark:text-[#F8FAFC] focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 dark:focus-visible:ring-[#38BDF8]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? "Hide confirmation password" : "Show confirmation password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
                  >
                    {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                {capsLockOn && (
                  <div role="status" className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    <TriangleAlert className="size-3.5 shrink-0" />
                    <span>Caps Lock is on</span>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                disabled={isLoading || !allRulesMet || !confirmPassword}
                className="admin-auth-btn mt-2 h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Updating password...
                  </>
                ) : (
                  "Update Administrator Password"
                )}
              </Button>
            </form>
          )}

          {view === "success" && (
            <div className="flex flex-col items-center gap-4 text-center py-2">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                <CheckCircle2 className="size-6" />
              </div>
              <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                Any previously configured two-factor authentication (TOTP) remains active. You will be prompted for your 6-digit code if 2FA is enabled.
              </p>
              <Button asChild className="admin-auth-btn mt-1 h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30">
                <Link href="/admin/login">Continue to Admin Sign In</Link>
              </Button>
            </div>
          )}
        </section>

        <footer className="text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          Isolated Admin Sessions &middot; Server-Side RBAC &middot; TOTP 2FA
        </footer>
      </main>
    </div>
  );
}

export default function AdminResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center admin-auth-bg">
          <Loader2 className="size-6 animate-spin text-[#2563EB] dark:text-[#38BDF8]" />
        </div>
      }
    >
      <AdminResetPasswordContent />
    </Suspense>
  );
}
