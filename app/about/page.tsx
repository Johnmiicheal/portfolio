import { EyeOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Meadow } from "@/components/about/Meadow";
import { Mosaic } from "@/components/home/Mosaic";
import { hop, hops } from "@/components/Hop";
import { TURN, Turn } from "@/components/Turn";
import { GREYNOTE, HISTORY, LUA } from "@/content/site";
import styles from "../centred.module.css";
import fit from "./about.module.css";

export const metadata: Metadata = {
  title: "About, Johnmicheal",
  description: "Johnmicheal designs and engineers software: AI agents, web apps and games. Where he has worked and studied.",
  alternates: { canonical: "/about" },
};

const away = { target: "_blank", rel: "noreferrer" } as const;

/** A brick, small enough to sit in a line of words. */
const Stud = ({ color }: { color: string }) => (
  <svg className={styles.icon} viewBox="0 0 22 18" aria-hidden="true">
    <rect x="5" y="1" width="12" height="5" rx="1.5" fill={color} />
    <rect x="1" y="5" width="20" height="12" rx="2" fill={color} />
    <rect x="1" y="14" width="20" height="3" rx="1" fill="#000" opacity=".18" />
  </svg>
);

type Row = (typeof HISTORY)[number]["rows"][number];
/**
 * The mark of a company or a school, in a little box with corners like an app's: its own logo where there is one, and
 * otherwise a drawn sign for what it is: a crossed-out eye for the one that can't be named.
 */
function Mark({ row }: { row: Row }) {
  const dark = "dark" in row, full = "full" in row;
  return (
    <span className={fit.mark} data-dark={dark || undefined} data-full={full || undefined} aria-hidden="true">
      {"logo" in row
        // eslint-disable-next-line @next/next/no-img-element -- a tiny picture, already the size it is shown at.
        ? <img src={`/logos/${row.logo}.webp`} alt="" width={72} height={72} decoding="async" />
        : <EyeOff size={14} strokeWidth={2} />}
    </span>
  );
}

/** The heading builds itself out of bricks; the sections under it hop in word by word, each a little after the one above. */
const SECTIONS = { start: 200, apart: 140, step: 20 };

/** Who he is, where he has worked and where he studied. */
export default function About() {
  const section = (i: number) => hops(SECTIONS.start + i * SECTIONS.apart, SECTIONS.step);
  const [work, study] = HISTORY;
  return (
    <Turn>
    <div className={fit.screen}>
    <main className={`${styles.page} ${fit.main}`}>
      <article className={styles.column}>
        <p className={styles.label}>About</p>
        <Mosaic className={`${styles.lead} ${fit.lead}`}>
          I design and engineer software.
          <span className={styles.soft}>
            I build <span className={styles.with}><Stud color="#e3000b" /><b>AI agents</b></span>, <span className={styles.with}><Stud color="#1460c4" /><b>web apps</b></span> and{" "}
            <span className={styles.with}><Stud color="#fbcb1c" /><b>games</b></span>.
          </span>
        </Mosaic>
        <hr className={`${styles.rule} ${fit.rule}`} />
        {hop(section(0), <div className={`${styles.text} ${fit.text}`}>
          <p>
            I work out what a product should be, design it, and build it until it ships. Then I keep monitoring it after it scales. Right now that’s at{" "}
            <a href={LUA} {...away}>Lua AI</a> (YC F25), where I’m a senior platform engineer on the operating system AI agents run on.
          </p>
          <p>
            Before Lua I was <a href={GREYNOTE} {...away}>Greynote</a>’s founding engineer, and took seven apps from a blank page to more than a hundred schools. Somewhere in there I picked up an MSc with distinction and a hackathon win. I also rebuilt everything I’ve made as an island of bricks, with a{" "}
            <Link href="/playground" prefetch={false} transitionTypes={TURN}>playground</Link> you can walk round, race through and knock down.
          </p>
        </div>)}
        <div className={`${styles.lists} ${fit.lists}`}>
          {[work, study].map((part, i) => (
            <section key={part.title}>
              {hop(section(i + 1), <>
                <h2 className={styles.heading}>{part.title}</h2>
                <ul className={`${styles.rows} ${fit.rows}`}>
                  {part.rows.map((row) => <li key={row.name}><Mark row={row} /><strong>{row.name}</strong><span className={styles.what}>{row.what}</span><time>{row.when}</time></li>)}
                </ul>
              </>)}
            </section>
          ))}
        </div>
      </article>
    </main>
    <Meadow className={fit.meadow} />
    </div>
    </Turn>
  );
}
