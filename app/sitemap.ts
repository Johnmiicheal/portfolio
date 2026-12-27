import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

/** Every page, the home page first. */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [["", 1], ["/work", 0.9], ["/about", 0.8], ["/playground", 0.7], ["/contact", 0.6]] as const;
  return pages.map(([path, priority]) => ({ url: `${SITE}${path}`, changeFrequency: "monthly", priority }));
}
