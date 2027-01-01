"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, CheckCircle2, Loader2, MailCheck } from "lucide-react";
import { PdfNextLogo } from "@/components/brand/PdfNextLogo";
import { useAuth } from "@/components/auth/AuthContext";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const { refreshUser, openAuthModal } = useAuth();
  const [status, setStatus] = useState<"verifying" | "success" | "error">("verifying");
  const [message, setMessage] = useState("Verifying your email address...");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Verification token is missing. Please open the full link from your email.");
      return;
    }

    fetch("/api/v1/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.detail?.error?.message || "This verification link is invalid or has expired."
          );
        }
        setStatus("success");
        setMessage(data.message || "Your email address has been verified.");
        refreshUser();
      })
      .catch((err: unknown) => {
        setStatus("error");
        setMessage(
          err instanceof Error
            ? err.message
            : "This verification link is invalid or has expired."
        );
      });
  }, [token, refreshUser]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
      <Card className="w-full max-w-md shadow-card-elevation">
        <CardHeader className="space-y-2 text-center">
          <div className="flex justify-center pb-1">
            <PdfNextLogo variant="full" theme="auto" size="md" />
          </div>
          <CardTitle className="text-xl font-semibold">Email Verification</CardTitle>
          <CardDescription className="text-xs">
            Confirming your PDFNext account email address
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {status === "verifying" && (
            <div className="py-4 flex flex-col items-center gap-3">
              <Loader2 className="size-7 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">{message}</p>
            </div>
          )}
          {status === "success" && (
            <Alert className="border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 text-left">
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
              <AlertDescription className="text-xs text-emerald-800 dark:text-emerald-200">
                {message}
              </AlertDescription>
            </Alert>
          )}
          {status === "error" && (
            <Alert variant="destructive" className="text-left">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{message}</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-2">
          {status === "success" ? (
            <Button asChild className="w-full h-9 text-xs">
              <Link href="/account">
                <MailCheck className="mr-2 size-3.5" />
                Go to My Account
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="w-full h-9 text-xs"
              onClick={() => openAuthModal("signin")}
            >
              Sign in to resend link
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
