"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shield, Lock, Mail, Loader2, AlertCircle, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AdminBackdrop } from "@/components/admin/AdminBackdrop";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail?.error?.message || "Invalid administrator credentials.");
      }

      const user = await res.json();
      if (user?.role !== "admin") {
        await fetch("/api/v1/auth/logout", {
          method: "POST",
          credentials: "include",
        }).catch(() => null);
        throw new Error("Administrative privileges are required to access this portal.");
      }

      router.push("/admin");
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed. Please try again.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center px-4 py-12">
      <AdminBackdrop />

      <div className="fixed top-5 right-5 z-20">
        <ThemeToggle className="glass-surface rounded-xl" />
      </div>

      <div className="relative z-10 w-full max-w-md flex flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="size-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#3B82F6] p-[1px] shadow-glow-blue">
            <div className="size-full rounded-[15px] bg-white/90 dark:bg-[#0B1220]/90 flex items-center justify-center">
              <Layers className="size-6 text-[#2563EB] dark:text-[#3B82F6]" />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <div className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#3B82F6]">
              <Shield className="size-3.5" />
              <span>PDFFlow Administration</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F8FAFC]">
              Administrator Sign In
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Restricted console. All authentication attempts are audited.
            </p>
          </div>
        </div>

        <div className="glass-surface-strong rounded-[20px] p-6 sm:p-7">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error && (
              <Alert variant="destructive" className="rounded-xl">
                <AlertCircle className="size-4" />
                <AlertDescription className="text-xs">{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="admin-email" className="text-xs font-medium text-[#111827] dark:text-[#F8FAFC]">
                Administrator Email
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                <Input
                  id="admin-email"
                  type="email"
                  placeholder="admin@pdfflow.local"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="h-10 pl-9 rounded-xl bg-white/75 dark:bg-[#0B1220]/60 border-slate-200/80 dark:border-white/10 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="admin-password" className="text-xs font-medium text-[#111827] dark:text-[#F8FAFC]">
                Password
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#64748B] dark:text-[#94A3B8]" />
                <Input
                  id="admin-password"
                  type="password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="h-10 pl-9 rounded-xl bg-white/75 dark:bg-[#0B1220]/60 border-slate-200/80 dark:border-white/10 text-sm"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="mt-2 h-10 w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm shadow-glow-blue"
            >
              {isLoading && <Loader2 className="mr-2 size-4 animate-spin" />}
              Sign in to Admin Console
            </Button>
          </form>
        </div>

        <p className="text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          Protected by server-side RBAC, HttpOnly sessions &amp; TOTP 2FA
        </p>
      </div>
    </div>
  );
}
