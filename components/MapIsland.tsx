"use client";

import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useLayoutEffect, useState } from "react";
import { describe } from "@/content/map";
import type { Over, Sight } from "@/lib/bricks/scene";
import type { SetId } from "@/lib/bricks/town";
import { COLORS } from "./plastics";
import { type BrickColor, MORPH, moulded, PITCH, Skin, useSwap } from "./Brick";
import brick from "./Brick.module.css";
import styles from "./MapIsland.module.css";

const SIGHT_COLORS: Record<Sight, BrickColor> = { london: "navy", anfield: "red", track: "orange", pier: "amber" };
/** The room round what it says, beside it and above and below, not counting the lit top and the foot. */
const ROOM = { x: 22, y: 12 }, LIT = 12, BAND = 8;
/** Between two bricks the pointer is on nothing for a moment. That is not worth closing for. */
const LINGER = 260;

/** The last thing the pointer was on, kept a little while after it leaves. */
function useLingering(over: Over | null): Over | null {
  const [kept, setKept] = useState(over);
  useEffect(() => {
    if (over) { setKept(over); return; }
    const gone = setTimeout(() => setKept(null), LINGER);
    return () => clearTimeout(gone);
  }, [over]);
  return kept;
}

/** A black brick, as many studs long as it needs to be to say what the pointer is on. */
function Island({ over, found }: { over: Over; found: readonly SetId[] }) {
  const still = useReducedMotion() ?? false, swap = useSwap(), key = `${over.kind} ${over.id}`;
  const [held, setHeld] = useState<HTMLElement | null>(null), [size, setSize] = useState<{ studs: number; high: number } | null>(null), [grown, setGrown] = useState(false);
  useLayoutEffect(() => {
    if (!held) return;
    // Whole studs only, the way bricks come.
    const measure = () => setSize({ studs: Math.max(3, Math.ceil((held.offsetWidth + ROOM.x * 2) / PITCH)), high: held.offsetHeight + ROOM.y * 2 + LIT + BAND });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(held);
    return () => watch.disconnect();
  }, [held]);
  const told = describe(over), color = over.kind === "place" ? COLORS[over.id] : SIGHT_COLORS[over.id], gold = over.kind === "place" && found.includes(over.id);
  const studs = size?.studs ?? 3;
  return (
    <m.div className={styles.island} {...swap}>
      {/* It comes in at the right size, and only grows or shrinks after that. */}
      <m.div className={styles.shape} initial={false} animate={{ width: size ? studs * PITCH : 0, height: size?.high ?? 0 }} transition={still || !grown ? { duration: 0 } : MORPH} onAnimationComplete={() => { if (size) setGrown(true); }}>
        <span className={brick.brick} style={moulded("dark")}><Skin studs={studs}>{null}</Skin></span>
        <AnimatePresence initial={false}>
          {/* Only the one coming in says how big it is, so the one going out can't be measured by mistake. */}
          <m.div key={key} ref={(node) => { if (node) setHeld(node); }} className={styles.held} role="status" initial={{ opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0, filter: "blur(3px)", transition: { duration: 0.1 } }} transition={still ? { duration: 0 } : { duration: 0.22, delay: 0.05 }}>
            <span className={styles.swatch} style={moulded(color)} aria-hidden="true" />
            <span className={styles.words}><strong>{told.name}</strong><span>{told.line}</span></span>
            {gold && <span className={styles.gold}><i aria-hidden="true" />Found</span>}
          </m.div>
        </AnimatePresence>
      </m.div>
    </m.div>
  );
}

/**
 * At the top of the map, a brick that says what the pointer is on. It is only there while there is something to say: it is
 * pressed on when you point at something, grows a stud at a time to fit, and is pulled off when you point at nothing. From up
 * here everything is small, so this is how you tell a place from the one next to it.
 */
export function MapIsland({ over, found }: { over: Over | null; found: readonly SetId[] }) {
  const shown = useLingering(over);
  return <div className={styles.dock}><AnimatePresence>{shown && <Island key="island" over={shown} found={found} />}</AnimatePresence></div>;
}
