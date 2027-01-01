"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { trackEvent } from "@/lib/analytics";
import type { AuthModalView, UserProfile } from "@/components/auth/types";

const LazyAuthModal = dynamic(
  () => import("@/components/auth/AuthModal").then((mod) => mod.AuthModal),
  { ssr: false }
);

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  googleEnabled: boolean;
  openAuthModal: (view?: AuthModalView, options?: { resetToken?: string; email?: string }) => void;
  closeAuthModal: () => void;
  refreshUser: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalView, setModalView] = useState<AuthModalView>("signin");
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [verifyEmailAddress, setVerifyEmailAddress] = useState<string | null>(null);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const res = await fetch("/api/v1/auth/me", { credentials: "include" });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data: UserProfile = await res.json();
      setUser(data);
      return data;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Skip public user auth polling on admin pages (separate auth boundary)
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      setIsLoading(false);
      return;
    }
    refreshUser();
  }, [pathname, refreshUser]);

  useEffect(() => {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return;
    fetch("/api/v1/auth/providers/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.google_enabled === "boolean") {
          setGoogleEnabled(data.google_enabled);
        }
      })
      .catch(() => {});
  }, [pathname]);

  // Surface OAuth callback error messages via toast if present in query string
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");
    const linked = params.get("linked");
    if (authError) {
      const messages: Record<string, string> = {
        google_cancelled: "Google sign-in was cancelled.",
        google_invalid_callback: "Invalid Google callback received. Please try again.",
        google_state_invalid: "Your sign-in session could not be verified. Please try again.",
        google_state_expired: "Your sign-in session expired. Please try again.",
        google_verification_failed: "Google identity verification failed. Please try again.",
        google_already_linked: "This Google account is already linked to another PDFNext user.",
        account_inactive: "This account is suspended or inactive.",
      };
      toast.error(messages[authError] || "Authentication failed. Please try again.");
      params.delete("auth_error");
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    } else if (linked === "google") {
      toast.success("Google account connected successfully.");
      params.delete("linked");
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    }
  }, [pathname]);

  const openAuthModal = useCallback(
    (view: AuthModalView = "signin", options?: { resetToken?: string; email?: string }) => {
      setModalView(view);
      setResetToken(options?.resetToken ?? null);
      setVerifyEmailAddress(options?.email ?? null);
      setModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const handleAuthenticated = useCallback(
    (authedUser: UserProfile) => {
      setUser(authedUser);
      setVerifyEmailAddress(authedUser.email);
      trackEvent("login", { method: authedUser.auth_provider || "email" });
      toast.success(`Signed in as ${authedUser.name || authedUser.email}`);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Ignore network errors during logout cleanup
    } finally {
      setUser(null);
      toast.success("Signed out successfully.");
      if (pathname.startsWith("/account")) {
        router.push("/");
      }
      router.refresh();
    }
  }, [pathname, router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        googleEnabled,
        openAuthModal,
        closeAuthModal,
        refreshUser,
        logout,
      }}
    >
      {children}
      {modalOpen && (
        <LazyAuthModal
          open={modalOpen}
          view={modalView}
          resetToken={resetToken}
          verifyEmailAddress={verifyEmailAddress}
          googleEnabled={googleEnabled}
          onOpenChange={setModalOpen}
          onViewChange={setModalView}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
