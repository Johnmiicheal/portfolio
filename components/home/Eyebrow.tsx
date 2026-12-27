"use client";

import { play } from "@/lib/sound";
import styles from "./Eyebrow.module.css";

/**
 * The line over his name: what he is, three things. Point at it and a fourth joins the list, the LEGO logo itself, slapped
 * on crooked like a sticker, with the snap of two bricks. The third thing hidden on the site, after the blossom tree and
 * the flower.
 */
export function Eyebrow({ className = "" }: { className?: string }) {
  return (
    <p className={`${className} ${styles.eyebrow}`} onPointerEnter={() => play("press")}>
      Dsgn / AI / Gamer
      {/* For the eyes only: read out, the line is the three things it says. */}
      <span className={styles.more} aria-hidden="true">
        <span className={styles.slash}>/</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logos/lego.svg" alt="" width={28} height={28} className={styles.lego} />
      </span>
    </p>
  );
}
