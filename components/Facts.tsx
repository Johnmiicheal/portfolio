"use client";

import { AnimatePresence } from "motion/react";
import { type RefObject, useEffect, useState } from "react";
import { FACTS } from "@/content/site";
import { Swapped, Tile } from "./Brick";
import styles from "./Facts.module.css";

/** He sits down first. Then he says it, for long enough to read it twice. */
const SETTLES = 700, STAYS = 7000;
/** How many he has told, so every bench has the next one. */
let told = 0;

/** One thing about him each time he sits down. The island keeps `anchor` over his head. */
export function Facts({ anchor }: { anchor: RefObject<HTMLDivElement | null> }) {
  const [fact, setFact] = useState<string | null>(null);
  useEffect(() => {
    const say = setTimeout(() => setFact(FACTS[told++ % FACTS.length]!), SETTLES), end = setTimeout(() => setFact(null), SETTLES + STAYS);
    return () => { clearTimeout(say); clearTimeout(end); };
  }, []);
  return (
    <div ref={anchor} className={styles.over} role="status">
      <AnimatePresence>{fact && <Swapped key={fact}><span className={styles.says}><Tile>{fact}</Tile></span></Swapped>}</AnimatePresence>
    </div>
  );
}
