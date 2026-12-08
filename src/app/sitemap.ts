import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { getSiteContent } from "@/i18n/server";

const staticRoutes = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/destinations", changeFrequency: "weekly", priority: 0.9 },
  { path: "/packages", changeFrequency: "weekly", priority: 0.9 },
  { path: "/fleet", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.6 },
  { path: "/booking", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/cancellation-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/payment-policy", changeFrequency: "yearly", priority: 0.3 },
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { packages } = await getSiteContent("en");
  return [
    ...staticRoutes.map((route) => ({
      url: `${siteConfig.siteUrl}${route.path}`,
      lastModified: new Date(),
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    })),
    ...packages.map((tour) => ({
      url: `${siteConfig.siteUrl}/packages/${tour.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.8,
      images: [`${siteConfig.siteUrl}${tour.image}`],
    })),
  ];
}
