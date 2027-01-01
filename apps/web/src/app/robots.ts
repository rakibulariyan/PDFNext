import { MetadataRoute } from "next";
import { SITE_URL } from "@/config/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/*",
          "/api/*",
          "/account",
          "/login",
          "/register",
          "/verify-email",
          "/reset-password",
          "/unsubscribe",
          "/health",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
