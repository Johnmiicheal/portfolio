import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

/** Everything may be read. The two addresses that only hand data to the pages (the island, the brick models) are no use to a search. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/town", "/work/models"] }, sitemap: `${SITE}/sitemap.xml`, host: SITE };
}
