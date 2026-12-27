"use client";

import { type RefObject, useEffect, useRef } from "react";
import styles from "./Power.module.css";

export type ShowPower = (power: number | null, x: number, y: number) => void;
/** From a tap along the grass to one that takes the net with it. */
const COLORS = ["#B4D63A", "#B4D63A", "#B4D63A", "#F5C518", "#F5C518", "#F7852F", "#F7852F", "#F24E1E"];

/** How hard you are about to kick it: a row of bricks over your head that clicks together while you hold the key. `show` is called every frame, so this never goes through React. */
export function Power({ show }: { show: RefObject<ShowPower | null> }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let had = -1;
    show.current = (power, x, y) => {
      const el = root.current;
      if (!el) return;
      el.toggleAttribute("data-on", power !== null);
      if (power === null) { had = -1; return; }
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      const count = Math.ceil(power * COLORS.length);
      if (count === had) return;
      had = count;
      el.querySelectorAll("i").forEach((brick, i) => brick.toggleAttribute("data-on", i < count));
      el.toggleAttribute("data-full", count === COLORS.length);
    };
    return () => { show.current = null; };
  }, [show]);
  return (
    <div ref={root} className={styles.over} aria-hidden="true">
      <span className={styles.tray}>{COLORS.map((color, i) => <i key={i} style={{ "--c": color } as React.CSSProperties} />)}</span>
    </div>
  );
}
