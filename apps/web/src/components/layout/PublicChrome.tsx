"use client";

import { usePathname } from "next/navigation";
import { AmbientBackdrop } from "@/components/layout/AmbientBackdrop";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BackToTopButton } from "@/components/layout/BackToTopButton";
import { MarketingPopupManager } from "@/components/marketing/MarketingPopupManager";

export function PublicChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute) {
    return <main className="flex-1 relative z-10 min-h-screen">{children}</main>;
  }

  return (
    <>
      <AmbientBackdrop />
      <Navbar />
      <main className="flex-1 relative z-10">{children}</main>
      <Footer />
      <BackToTopButton />
      <MarketingPopupManager />
    </>
  );
}
