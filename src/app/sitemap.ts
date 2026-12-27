import type { MetadataRoute } from "next";
import { COMPARE_PAGES, FOR_PAGES, TOOL_PAGES } from "@/lib/pseo-data";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app").replace(/\/$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/pricing`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/integrations`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${baseUrl}/signup`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  const compareRoutes: MetadataRoute.Sitemap = COMPARE_PAGES.map((p) => ({
    url: `${baseUrl}/compare/${p.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const toolRoutes: MetadataRoute.Sitemap = TOOL_PAGES.map((p) => ({
    url: `${baseUrl}/tools/${p.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const forRoutes: MetadataRoute.Sitemap = FOR_PAGES.map((p) => ({
    url: `${baseUrl}/for/${p.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  return [...staticRoutes, ...compareRoutes, ...toolRoutes, ...forRoutes];
}
