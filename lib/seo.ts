import type { Metadata } from "next";

/** Where the site lives. Every link a search engine or a share card is given is made from this. */
export const SITE = "https://johnmicheal.xyz";
export const NAME = "Johnmicheal Elijah";

/** The picture shown wherever a link to the site is pasted: his name over the meadow. The same one for every page. */
const PICTURE = { url: "/og.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Johnmicheal, over a meadow built out of bricks with trees, flowers, a rabbit and a red bird." };

/**
 * What a page says about itself: to a search engine (title, description, the one address it is known by) and to wherever
 * its link is pasted (the card's title, description, address and picture). A page that gives its own share details
 * replaces the site's whole, picture and all, so each is given the lot here, not just what differs.
 */
export function seo(path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "Johnmicheal", locale: "en_GB", title, description, url: path, images: [PICTURE] },
    twitter: { card: "summary_large_image", title, description, images: [PICTURE] },
  };
}
