"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AdminAuthBackdrop } from "@/components/admin/AdminAuthBackdrop";
import { AdminOtpInput } from "@/components/admin/AdminOtpInput";
import { PdfNextIcon } from "@/components/brand/PdfNextLogo";

type AuthView = "login" | "mfa" | "forgot" | "forgot-sent";

function AdminLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialView: AuthView = searchParams.get("view") === "forgot" ? "forgot" : "login";

  const [view, setView] = useState<AuthView>(initialView);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const [mfaToken, setMfaToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({});

  const submitLockRef = useRef(false);

  useEffect(() => {
    if (searchParams.get("view") === "forgot") {
      setView("forgot");
    }
  }, [searchParams]);

  const handleKeyModifier = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const resetFeedback = () => {
    setError(null);
    setFieldError({});
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isLoading) return;
    resetFeedback();

    const trimmedEmail = email.trim();
    const errs: { email?: string; password?: string } = {};
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = "Enter a valid administrator email address.";
    }
    if (!password) {
      errs.password = "Enter your administrator password.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldError(errs);
      return;
    }

    submitLockRef.current = true;
    setIsLoading(true);
    setStatusText("Verifying credentials...");

    try {
      const res = await fetch("/api/v1/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error("Too many sign-in attempts. Please wait a few minutes and try again.");
        }
        throw new Error(
          data.detail?.error?.message || "Invalid administrator email or password."
        );
      }

      if (data?.mfa_required && data?.mfa_token) {
        setMfaToken(data.mfa_token);
        setMfaCode("");
        setPassword("");
        setView("mfa");
        return;
      }

      if (data?.role !== "admin") {
        await fetch("/api/v1/admin/auth/logout", {
          method: "POST",
          credentials: "include",
        }).catch(() => null);
        throw new Error("Administrative privileges are required to access this console.");
      }

      setStatusText("Opening console...");
      router.push("/admin");
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Please try again."
      );
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
      setStatusText("");
    }
  };

  const submitMfaCode = async (rawCode: string) => {
    if (submitLockRef.current || isLoading) return;
    const cleaned = rawCode.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      setError("Enter the complete 6-digit verification code from your authenticator app.");
      return;
    }

    setError(null);
    submitLockRef.current = true;
    setIsLoading(true);
    setStatusText("Verifying code...");

    try {
      const res = await fetch("/api/v1/admin/auth/2fa/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ mfa_token: mfaToken, code: cleaned }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const codeErr = data.detail?.error?.code;
        if (codeErr === "MFA_TOKEN_EXPIRED" || codeErr === "MFA_TOKEN_INVALID") {
          setView("login");
          setMfaToken("");
          setMfaCode("");
        }
        throw new Error(
          data.detail?.error?.message || "Invalid or expired verification code."
        );
      }

      setStatusText("Opening console...");
      router.push("/admin");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed. Please try again.");
      setMfaCode("");
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
      setStatusText("");
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMfaCode(mfaCode);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isLoading) return;
    resetFeedback();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldError({ email: "Enter a valid administrator email address." });
      return;
    }

    submitLockRef.current = true;
    setIsLoading(true);
    setStatusText("Sending recovery link...");

    try {
      const res = await fetch("/api/v1/admin/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: trimmedEmail }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error("Too many recovery requests. Please wait a few minutes and try again.");
        }
        throw new Error(
          data.detail?.error?.message || "Unable to process your request right now."
        );
      }

      setView("forgot-sent");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to process your request right now.");
    } finally {
      submitLockRef.current = false;
      setIsLoading(false);
      setStatusText("");
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center px-4 py-10 sm:py-14">
      <AdminAuthBackdrop />

      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-2">
        <ThemeToggle className="admin-auth-card rounded-xl" />
      </div>

      <main className="relative z-10 w-full max-w-[440px] flex flex-col gap-6">
        {/* Brand Header */}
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
              {view === "login" && "Administrator Sign In"}
              {view === "mfa" && "Two-Factor Verification"}
              {view === "forgot" && "Recover Admin Access"}
              {view === "forgot-sent" && "Check Your Inbox"}
            </h1>
            <p className="max-w-sm text-xs sm:text-[13px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              {view === "login" &&
                "Restricted management console. All authentication events are logged for security."}
              {view === "mfa" &&
                "Enter the 6-digit verification code from your authenticator app to continue."}
              {view === "forgot" &&
                "Enter your administrator email address to receive a single-use password reset link."}
              {view === "forgot-sent" &&
                "If an active administrator account matches that email, a reset link has been sent."}
            </p>
          </div>
        </div>

        {/* Frosted Metallic Glass Card */}
        <section className="admin-auth-card rounded-[22px] p-6 sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/60 dark:via-cyan-300/40 to-transparent"
          />

          {/* LOGIN VIEW */}
          {view === "login" && (
            <form onSubmit={handleLoginSubmit} noValidate className="flex flex-col gap-4">
              {error && (
                <Alert variant="destructive" className="rounded-xl border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300">
                  <AlertCircle className="size-4" />
                  <AlertDescription className="text-xs leading-relaxed">{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="admin-email" className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0]">
                  Administrator Email
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                  <Input
                    id="admin-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError.email) setFieldError((p) => ({ ...p, email: undefined }));
                    }}
                    disabled={isLoading}
                    required
                    autoComplete="username"
                    aria-invalid={Boolean(fieldError.email)}
                    className="h-11 pl-10 pr-3.5 rounded-xl bg-white/80 dark:bg-[#070E1C]/75 border-slate-300/80 dark:border-slate-600/45 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 dark:focus-visible:ring-[#38BDF8]/30 focus-visible:border-[#2563EB] dark:focus-visible:border-[#38BDF8]"
                  />
                </div>
                {fieldError.email && (
                  <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{fieldError.email}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="admin-password" className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0]">
                    Password
                  </Label>
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setView("forgot");
                    }}
                    className="text-[11px] font-medium text-[#1D4ED8] dark:text-[#38BDF8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                  <Input
                    id="admin-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldError.password) setFieldError((p) => ({ ...p, password: undefined }));
                    }}
                    onKeyUp={handleKeyModifier}
                    onKeyDown={handleKeyModifier}
                    onBlur={() => setCapsLockOn(false)}
                    disabled={isLoading}
                    required
                    autoComplete="current-password"
                    aria-invalid={Boolean(fieldError.password)}
                    className="h-11 pl-10 pr-11 rounded-xl bg-white/80 dark:bg-[#070E1C]/75 border-slate-300/80 dark:border-slate-600/45 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 dark:focus-visible:ring-[#38BDF8]/30 focus-visible:border-[#2563EB] dark:focus-visible:border-[#38BDF8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                {fieldError.password && (
                  <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{fieldError.password}</p>
                )}

                {capsLockOn && (
                  <div
                    role="status"
                    className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                  >
                    <TriangleAlert className="size-3.5 shrink-0" />
                    <span>Caps Lock is on</span>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                disabled={isLoading}
                className="admin-auth-btn mt-2 h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    {statusText || "Signing in..."}
                  </>
                ) : (
                  "Sign in to Admin Console"
                )}
              </Button>
            </form>
          )}

          {/* TWO-FACTOR CHALLENGE VIEW */}
          {view === "mfa" && (
            <form onSubmit={handleMfaSubmit} className="flex flex-col gap-5">
              {error && (
                <Alert variant="destructive" className="rounded-xl border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300">
                  <AlertCircle className="size-4" />
                  <AlertDescription className="text-xs leading-relaxed">{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-2">
                <Label className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0] text-center">
                  6-Digit Authenticator Code
                </Label>
                <AdminOtpInput
                  value={mfaCode}
                  onChange={(val) => {
                    setMfaCode(val);
                    if (error) setError(null);
                  }}
                  onComplete={submitMfaCode}
                  disabled={isLoading}
                  hasError={Boolean(error)}
                />
                <p className="text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  You can paste the code directly from your authenticator app.
                </p>
              </div>

              <div className="flex flex-col gap-2.5">
                <Button
                  type="submit"
                  disabled={isLoading || mfaCode.length !== 6}
                  className="admin-auth-btn h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      {statusText || "Verifying..."}
                    </>
                  ) : (
                    <>
                      <KeyRound className="mr-2 size-4" />
                      Verify and Sign In
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  disabled={isLoading}
                  onClick={() => {
                    resetFeedback();
                    setMfaToken("");
                    setMfaCode("");
                    setView("login");
                  }}
                  className="h-10 w-full rounded-xl text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
                >
                  <ArrowLeft className="mr-1.5 size-3.5" />
                  Back to sign in
                </Button>
              </div>
            </form>
          )}

          {/* FORGOT PASSWORD VIEW */}
          {view === "forgot" && (
            <form onSubmit={handleForgotSubmit} noValidate className="flex flex-col gap-4">
              {error && (
                <Alert variant="destructive" className="rounded-xl border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300">
                  <AlertCircle className="size-4" />
                  <AlertDescription className="text-xs leading-relaxed">{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="admin-forgot-email" className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0]">
                  Administrator Email
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                  <Input
                    id="admin-forgot-email"
                    type="email"
                    inputMode="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError.email) setFieldError({});
                    }}
                    disabled={isLoading}
                    required
                    autoComplete="email"
                    aria-invalid={Boolean(fieldError.email)}
                    className="h-11 pl-10 pr-3.5 rounded-xl bg-white/80 dark:bg-[#070E1C]/75 border-slate-300/80 dark:border-slate-600/45 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 dark:focus-visible:ring-[#38BDF8]/30"
                  />
                </div>
                {fieldError.email && (
                  <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{fieldError.email}</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                Reset links expire shortly, work only once, revoke all active sessions on completion, and never bypass TOTP two-factor authentication.
              </div>

              <Button
                type="submit"
                disabled={isLoading}
                className="admin-auth-btn mt-1 h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    {statusText || "Sending link..."}
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                disabled={isLoading}
                onClick={() => {
                  resetFeedback();
                  setView("login");
                }}
                className="h-10 w-full rounded-xl text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
              >
                <ArrowLeft className="mr-1.5 size-3.5" />
                Back to sign in
              </Button>
            </form>
          )}

          {/* FORGOT PASSWORD EMAIL SENT VIEW */}
          {view === "forgot-sent" && (
            <div className="flex flex-col items-center gap-4 text-center py-2">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                <CheckCircle2 className="size-6" />
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Recovery request processed
                </p>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  Check the inbox (and spam folder) for a single-use administrator password reset link. The link expires automatically for security.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => {
                  resetFeedback();
                  setView("login");
                }}
                className="admin-auth-btn mt-1 h-11 w-full rounded-xl text-white font-semibold text-sm border border-blue-400/30"
              >
                Return to Sign In
              </Button>
            </div>
          )}
        </section>

        {/* Footer — strictly factual implemented security controls */}
        <footer className="flex flex-col items-center gap-2 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <span>Isolated Admin Sessions</span>
            <span aria-hidden="true" className="text-slate-400/60">&middot;</span>
            <span>Server-Side RBAC</span>
            <span aria-hidden="true" className="text-slate-400/60">&middot;</span>
            <span>HttpOnly Cookies</span>
            <span aria-hidden="true" className="text-slate-400/60">&middot;</span>
            <span>TOTP 2FA</span>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center admin-auth-bg">
          <Loader2 className="size-6 animate-spin text-[#2563EB] dark:text-[#38BDF8]" />
        </div>
      }
    >
      <AdminLoginContent />
    </Suspense>
  );
}
