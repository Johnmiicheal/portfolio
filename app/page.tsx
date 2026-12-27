import { Eyebrow } from "@/components/home/Eyebrow";
import { Mosaic } from "@/components/home/Mosaic";
import { Signpost } from "@/components/home/Signpost";
import { hop, hops } from "@/components/Hop";
import { Turn } from "@/components/Turn";
import { LUA } from "@/content/site";
import styles from "./home.module.css";

/** His name builds itself out of bricks once the street sign is up; the three facts along the bottom hop in after it, word by word. */
const FACTS = { start: 700, step: 26 };

/**
 * One screen: the street sign in the middle, which is the way to everywhere else, his name in the top left, the pages in
 * the top right, and three things about him along the bottom.
 */
export default function Home() {
  const count = hops(FACTS.start, FACTS.step);
  return (
    <Turn>
    <main className={styles.home}>
      <Signpost />
      <header className={styles.name}>
        <Eyebrow className={styles.label} />
        <Mosaic className={styles.lead}>Johnmicheal Elijah</Mosaic>
      </header>
      <dl className={styles.facts}>
        <div><dt>Based in</dt>{hop(count, <dd>London, UK</dd>)}</div>
        <div><dt>Focus</dt>{hop(count, <dd>AI agents, web apps and games</dd>)}</div>
        <div><dt>Now</dt>{hop(count, <dd><a href={LUA} target="_blank" rel="noreferrer">Lua AI (YC F25)</a></dd>)}</div>
      </dl>
    </main>
    </Turn>
  );
}
