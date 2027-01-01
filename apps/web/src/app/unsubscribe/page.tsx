"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { PdfNextLogo } from "@/components/brand/PdfNextLogo";

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Processing your unsubscribe request...");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Unsubscribe token is missing.");
      return;
    }
    fetch("/api/v1/email/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail?.error?.message || "Invalid unsubscribe link.");
        setStatus("success");
        setMessage(data.message || "You have been unsubscribed from optional PDFNext marketing emails.");
      })
      .catch((err: unknown) => {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Could not process unsubscribe request.");
      });
  }, [token]);

  return (
    <div className="max-w-7xl mx-auto px-4 flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
      <Card className="w-full max-w-md shadow-card-elevation">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center">
            <PdfNextLogo variant="full" theme="auto" size="md" />
          </div>
          <CardTitle className="text-xl">Email Preferences</CardTitle>
          <CardDescription className="text-xs">Marketing unsubscribe confirmation</CardDescription>
        </CardHeader>
        <CardContent>
          {status === "loading" && (
            <div className="flex flex-col items-center gap-2 py-4">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-xs text-muted-foreground">{message}</p>
            </div>
          )}
          {status === "success" && (
            <Alert className="border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/40">
              <CheckCircle2 className="size-4 text-emerald-600" />
              <AlertDescription className="text-xs text-emerald-800 dark:text-emerald-200">
                {message} Essential security and billing notifications are unaffected.
              </AlertDescription>
            </Alert>
          )}
          {status === "error" && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{message}</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="justify-center">
          <Button asChild variant="outline" size="sm" className="text-xs">
            <Link href="/">Return to PDFNext</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="size-6 animate-spin text-primary" /></div>}>
      <UnsubscribeContent />
    </Suspense>
  );
}
