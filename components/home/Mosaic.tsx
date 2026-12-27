"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./Mosaic.module.css";

/**
 * A heading that puts itself together out of tiny bricks, then hands over to the real words. While it builds the words are
 * there but unseen, so they can be measured, read out and found. Without scripts, or with less motion asked for, it is
 * just the heading. On the home page it waits until the street sign has been put together.
 */
export function Mosaic({ className = "", children, delay = 0 }: { className?: string; children: ReactNode; delay?: number }) {
  const heading = useRef<HTMLHeadingElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [built, setBuilt] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    if (!("motion" in html.dataset)) { setBuilt(true); return; }
    let stop = () => {}, timer = 0, gone = false;
    const begin = () => {
      timer = window.setTimeout(() => void document.fonts.ready.then(async () => {
        if (gone || !heading.current || !canvas.current) return;
        const { buildMosaic } = await import("@/lib/home/mosaic");
        if (gone) return;
        const size = parseFloat(getComputedStyle(heading.current).fontSize);
        const words = heading.current.firstElementChild as HTMLElement;
        // The words show from the left as far as the bricks have landed, with a soft edge, so each letter becomes itself as its bricks go down.
        heading.current.dataset.building = "";
        const reveal = (px: number) => { words.style.setProperty("--reveal", `${Math.round(px)}px`); };
        reveal(-40);
        stop = buildMosaic(words, canvas.current, { cell: Math.max(3, Math.round(size / 9)), reveal, done: () => {
          // Built first, then no longer building, so there is never a moment when it is neither and hides.
          if (heading.current) { heading.current.dataset.built = ""; delete heading.current.dataset.building; }
          setBuilt(true);
        } });
      }), delay);
    };
    if ("intro" in html.dataset) addEventListener("intro:settle", begin, { once: true }); else begin();
    return () => { gone = true; clearTimeout(timer); stop(); removeEventListener("intro:settle", begin); };
  }, [delay]);
  return (
    <h1 ref={heading} className={`${className} ${styles.heading}`} data-built={built || undefined}>
      <span className={styles.words}>{children}</span>
      <canvas ref={canvas} className={styles.mosaic} aria-hidden="true" />
    </h1>
  );
}
