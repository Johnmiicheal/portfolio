import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { Bangers, Bungee, Chewy, Gabarito, Jersey_10, Luckiest_Guy, Permanent_Marker, Titan_One } from "next/font/google";
import type { ReactNode } from "react";
import { Nav } from "@/components/Nav";
import { Sounds } from "@/components/Sounds";
import { BackHome } from "@/components/work/BackHome";
import { cursorStyles } from "./cursors";
import "./globals.css";

/** Labels are in squares, two thick, like the name on the hill. Sentences are in something easier on the eyes. */
const jersey = Jersey_10({ weight: "400", subsets: ["latin"], variable: "--font-label" });
const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-text" });
/**
 * The stickers' lettering, each in a face with some fun in it, the way stickers are: comic, fat cartoon, marker pen,
 * rounded, shop sign, heavy. Only the stickers use them, drawn onto the bricks, so none is fetched until a sticker asks.
 */
const comic = Bangers({ weight: "400", subsets: ["latin"], preload: false, display: "swap", variable: "--font-comic" });
const fat = Luckiest_Guy({ weight: "400", subsets: ["latin"], preload: false, display: "swap", variable: "--font-fat" });
const marker = Permanent_Marker({ weight: "400", subsets: ["latin"], preload: false, display: "swap", variable: "--font-marker" });
const round = Chewy({ weight: "400", subsets: ["latin"], preload: false, display: "swap", variable: "--font-round" });
const sign = Bungee({ weight: "400", subsets: ["latin"], preload: false, display: "swap", variable: "--font-sign" });
const heavy = Titan_One({ weight: "400", subsets: ["latin"], preload: false, display: "swap", variable: "--font-heavy" });
const fun = [comic, fat, marker, round, sign, heavy];

const title = "Johnmicheal";
const description = "Johnmicheal designs and engineers software: AI agents, web apps and games. Everything he has made, and a playground built out of bricks.";

export const metadata: Metadata = {
  metadataBase: new URL("https://johnmicheal.xyz"),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Johnmicheal", title, description, url: "/" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

/**
 * Before anything is drawn: whether things may move, and, on the home page, that the street sign should be put together
 * in front of them. Set here so the page never shows itself first and then hides.
 */
const MOTION = `try{var d=document.documentElement;if(!matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.motion="";if(location.pathname==="/"){d.dataset.intro="";var l=document.createElement("link");l.rel="preload";l.as="image";l.href="/brick.webp";document.head.appendChild(l)}}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${jersey.variable} ${gabarito.variable} ${fun.map((f) => f.variable).join(" ")}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOTION }} />
        <style dangerouslySetInnerHTML={{ __html: cursorStyles }} />
      </head>
      <body>
        {/*
          What is on every page is here, once, and not in the pages: it is never taken away and put back, so it never moves.
          The button home comes before the page and the list of pages after it, which is the order Tab finds them in.
        */}
        <BackHome />
        {children}
        <Nav />
        <Sounds />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
