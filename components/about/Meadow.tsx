"use client";

import { useEffect, useRef, useState } from "react";
import { onLeave } from "@/lib/leave";
import styles from "./Meadow.module.css";

/** The foot of the about page: a meadow of bricks to plant a flower in before you go. */
export function Meadow({ className = "" }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // The words asking for a flower come with the meadow, once it is there to plant one in, not before it.
  const [there, setThere] = useState(false);
  useEffect(() => {
    let gone = false, made: { dispose(): void } | null = null, noLeave = () => {};
    void import("@/lib/about/meadow").then(async ({ createMeadow }) => {
      if (gone || !canvas.current) return;
      const meadow = await createMeadow(canvas.current, { still: matchMedia("(prefers-reduced-motion: reduce)").matches });
      // Seen sinking away before the page turns.
      if (gone) meadow.dispose(); else { made = meadow; noLeave = onLeave(() => meadow.leave()); setThere(true); }
    }).catch((e: unknown) => { console.error("The meadow could not be built.", e); });
    return () => { gone = true; noLeave(); made?.dispose(); };
  }, []);
  return (
    <footer className={`${styles.meadow} ${className}`} data-there={there || undefined}>
      <p className={styles.ask}>plant a flower before you go!</p>
      <canvas ref={canvas} className={styles.canvas} aria-label="A meadow of bricks. Click anywhere on it to plant a flower." />
    </footer>
  );
}
