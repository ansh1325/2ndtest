import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app").replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/compare/", "/tools/", "/for/"],
        disallow: ["/dashboard", "/api/", "/r/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
