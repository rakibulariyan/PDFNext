"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
} from "lucide-react";
import { PdfNextLogo } from "@/components/brand/PdfNextLogo";
import { GoogleLogo } from "@/components/auth/GoogleLogo";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import type { AuthModalView, UserProfile } from "@/components/auth/types";

interface AuthModalProps {
  open: boolean;
  view: AuthModalView;
  resetToken?: string | null;
  verifyEmailAddress?: string | null;
  googleEnabled: boolean;
  onOpenChange: (open: boolean) => void;
  onViewChange: (view: AuthModalView) => void;
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthModal({
  open,
  view,
  resetToken,
  verifyEmailAddress,
  googleEnabled,
  onOpenChange,
  onViewChange,
  onAuthenticated,
}: AuthModalProps) {
  const pathname = usePathname();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(verifyEmailAddress || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, [view, open]);

  useEffect(() => {
    if (verifyEmailAddress) setEmail(verifyEmailAddress);
  }, [verifyEmailAddress]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleGoogleAuth = () => {
    setError(null);
    if (!googleEnabled) {
      setError(
        "Google Sign-In is not configured yet in this environment. Please continue with email or configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
      );
      return;
    }
    const returnTo = encodeURIComponent(pathname || "/");
    window.location.href = `/api/v1/auth/google/start?return_to=${returnTo}`;
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim(),
          password,
          remember_me: rememberMe,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Invalid email or password.");
      }
      await fetch("/api/v1/auth/link-guest", { method: "POST", credentials: "include" }).catch(() => null);
      onAuthenticated(data);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!acceptTerms) {
      setError("Please accept the Terms of Service and Privacy Policy to continue.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: name.trim() || undefined,
          email: email.trim(),
          password,
          accept_terms: acceptTerms,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not create your account.");
      }
      await fetch("/api/v1/auth/link-guest", { method: "POST", credentials: "include" }).catch(() => null);
      onAuthenticated(data);
      setCooldown(60);
      onViewChange("verify-email");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Unable to send reset link.");
      }
      setSuccess(
        data.message ||
          "If an account exists for that email address, we have sent a password reset link."
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Request failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!resetToken) {
      setError("Reset token is missing. Please open the link from your email again.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: resetToken, new_password: password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Unable to reset password.");
      }
      setSuccess("Password updated successfully. You can now sign in.");
      setPassword("");
      setConfirmPassword("");
      setTimeout(() => onViewChange("signin"), 1200);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Reset failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (cooldown > 0) return;
    setError(null);
    setSuccess(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not resend verification email.");
      }
      setSuccess(data.message || "Verification email sent.");
      setCooldown(60);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to resend email.");
    } finally {
      setIsLoading(false);
    }
  };

  const headingByView: Record<AuthModalView, { title: string; subtitle: string }> = {
    signin: {
      title: "Welcome back",
      subtitle: "Sign in to continue to PDFNext.",
    },
    signup: {
      title: "Create your free account",
      subtitle: "Save your history, unlock higher limits, and manage your PDFs.",
    },
    "forgot-password": {
      title: "Reset your password",
      subtitle: "Enter your email address and we'll send you a recovery link.",
    },
    "reset-password": {
      title: "Choose a new password",
      subtitle: "Your existing sessions will be signed out after updating.",
    },
    "verify-email": {
      title: "Check your email",
      subtitle: email
        ? `We sent a verification link to ${email}.`
        : "Confirm your email address to verify your PDFNext account.",
    },
  };

  const currentHeading = headingByView[view];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-[440px] max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl shadow-2xl p-6 sm:p-7">
        <DialogHeader className="items-center text-center space-y-2 pb-1">
          <div className="flex justify-center pb-1">
            <PdfNextLogo variant="full" theme="auto" size="md" />
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {currentHeading.title}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
            {currentHeading.subtitle}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          {error && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          {success && (
            <Alert className="border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 py-2.5">
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
              <AlertDescription className="text-xs">{success}</AlertDescription>
            </Alert>
          )}

          {(view === "signin" || view === "signup") && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleGoogleAuth}
                className="w-full h-10 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-sm font-medium gap-2.5"
              >
                <GoogleLogo className="size-4" />
                <span>Continue with Google</span>
              </Button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="mx-3 shrink-0 text-[11px] text-muted-foreground">
                  or continue with email
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>
            </>
          )}

          {view === "signin" && (
            <form onSubmit={handleSignIn} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="auth-signin-email" className="text-xs font-medium">
                  Email address
                </Label>
                <Input
                  id="auth-signin-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="h-10 rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="auth-signin-password" className="text-xs font-medium">
                    Password
                  </Label>
                  <button
                    type="button"
                    onClick={() => onViewChange("forgot-password")}
                    className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="auth-signin-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="h-10 rounded-lg pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="size-4 rounded border-slate-300 dark:border-slate-700 accent-primary"
                  />
                  <span>Remember me</span>
                </label>
              </div>

              <Button type="submit" className="w-full h-10 rounded-lg font-medium" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
                Sign In
              </Button>

              <p className="text-center text-xs text-muted-foreground pt-1">
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => onViewChange("signup")}
                  className="font-medium text-primary hover:underline"
                >
                  Sign up
                </button>
              </p>

              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                By continuing, you agree to PDFNext&apos;s{" "}
                <Link
                  href="/terms-of-service"
                  onClick={() => onOpenChange(false)}
                  className="underline hover:text-foreground"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy-policy"
                  onClick={() => onOpenChange(false)}
                  className="underline hover:text-foreground"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </form>
          )}

          {view === "signup" && (
            <form onSubmit={handleSignUp} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="auth-signup-name" className="text-xs font-medium">
                  Full name
                </Label>
                <Input
                  id="auth-signup-name"
                  type="text"
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
                  className="h-10 rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-signup-email" className="text-xs font-medium">
                  Email address
                </Label>
                <Input
                  id="auth-signup-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="h-10 rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-signup-password" className="text-xs font-medium">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="auth-signup-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="h-10 rounded-lg pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <PasswordStrength password={password} />
              </div>

              <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-muted-foreground cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 rounded border-slate-300 dark:border-slate-700 accent-primary"
                />
                <span>
                  I agree to the{" "}
                  <Link
                    href="/terms-of-service"
                    onClick={() => onOpenChange(false)}
                    className="font-medium text-foreground underline"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy-policy"
                    onClick={() => onOpenChange(false)}
                    className="font-medium text-foreground underline"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>

              <Button type="submit" className="w-full h-10 rounded-lg font-medium" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
                Create Account
              </Button>

              <p className="text-center text-xs text-muted-foreground pt-1">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => onViewChange("signin")}
                  className="font-medium text-primary hover:underline"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}

          {view === "forgot-password" && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="auth-forgot-email" className="text-xs font-medium">
                  Email address
                </Label>
                <Input
                  id="auth-forgot-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="h-10 rounded-lg"
                />
              </div>

              <Button type="submit" className="w-full h-10 rounded-lg font-medium" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
                Send Reset Link
              </Button>

              <button
                type="button"
                onClick={() => onViewChange("signin")}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft className="size-3.5" />
                Back to sign in
              </button>
            </form>
          )}

          {view === "reset-password" && (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="auth-reset-password" className="text-xs font-medium">
                  New password
                </Label>
                <div className="relative">
                  <Input
                    id="auth-reset-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="h-10 rounded-lg pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <PasswordStrength password={password} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-reset-confirm" className="text-xs font-medium">
                  Confirm new password
                </Label>
                <div className="relative">
                  <Input
                    id="auth-reset-confirm"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="h-10 rounded-lg pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" className="w-full h-10 rounded-lg font-medium" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
                Update Password
              </Button>
            </form>
          )}

          {view === "verify-email" && (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary">
                <MailCheck className="size-6" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your account is ready! Click the link in your email to verify your address. You can continue working with your PDF immediately.
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResendVerification}
                  disabled={isLoading || cooldown > 0}
                  className="w-full h-10 rounded-lg text-xs font-medium"
                >
                  {isLoading && <Loader2 className="mr-2 size-3.5 animate-spin" />}
                  {cooldown > 0
                    ? `Resend verification email (${cooldown}s)`
                    : "Resend verification email"}
                </Button>
                <Button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="w-full h-10 rounded-lg text-xs font-medium"
                >
                  Continue to PDFNext
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
