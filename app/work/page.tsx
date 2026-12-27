import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Turn } from "@/components/Turn";
import { Mosaic } from "@/components/home/Mosaic";
import { type Stocked, Vending } from "@/components/work/Vending";
import { partsList } from "@/content/book";
import { FEATURED, MORE } from "@/content/site";
import { MODELS, type ModelId } from "@/lib/bricks/models";
import { seo } from "@/lib/seo";
import styles from "./work.module.css";

export const metadata: Metadata = seo(
  "/work", "Projects, Johnmicheal",
  "What Johnmicheal has designed and built since 2022: AI agents, web apps and games, each one a brick model in a vending machine.",
);

const away = { target: "_blank", rel: "noreferrer" } as const;

/** What the link opens. */
const leadsTo = (href: string) => /youtu\.?be/.test(href) ? "Watch the demo" : href.includes("github.com") ? "View on GitHub" : "Visit the site";

/** The four to see first, then the rest, each with its picture from the old site and the pieces its place in the playground took. */
const PROJECTS = [...FEATURED.map((p) => ({ ...p, picture: `/work/${p.slug}.webp` })), ...MORE.map((p) => ({ ...p, picture: `/work/${p.slug}-1.webp` }))]
  .map((p) => ({ ...p, slug: p.slug as ModelId, pieces: partsList(MODELS[p.slug as ModelId]()).total }));
/** What the vending machine is stocked with: every project, in the order they are on the wall. */
const STOCK: Stocked[] = PROJECTS.map(({ slug, name, pieces }) => ({ slug, name, pieces }));

export default function Work() {
  return (
    <Turn>
    <main className={styles.work}>
      <div className={styles.words}>
        <header className={styles.head}>
          <Mosaic className={styles.lead}>Projects &amp; Work.</Mosaic>
          {/* Where the brick from the street sign lands. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brick.webp" alt="" width={360} height={243} className={styles.brick} style={{ viewTransitionName: "carry" }} />
        </header>
        <ol className={styles.projects}>
          {PROJECTS.map((p, i) => (
            <li key={p.slug} id={p.slug} className={styles.project} style={{ "--i": i } as CSSProperties}>
              <a href={p.href} {...away} className={styles.card} tabIndex={-1} aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.picture} alt="" width={1438} height={1268} loading={p === PROJECTS[0] ? "eager" : "lazy"} decoding="async" />
              </a>
              <div className={styles.about}>
                <h2>{p.name}</h2>
                <p className={styles.caption}>{p.caption}</p>
                <a href={p.href} {...away} className={styles.go}>{leadsTo(p.href)}<ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" /></a>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <Vending projects={STOCK} />
    </main>
    </Turn>
  );
}
