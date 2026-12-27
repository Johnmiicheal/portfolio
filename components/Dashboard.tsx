"use client";

import { AnimatePresence } from "motion/react";
import { type RefObject, useEffect, useState } from "react";
import type { Dash } from "@/lib/bricks/race";
import { Cap, Prompt, Swapped } from "./Brick";
import styles from "./Dashboard.module.css";

export type Lap = { time: number; record: boolean; finished: number | null };

const LAPS = 3;
export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const FINISH = ["You won!", "Second place", "Third place", "Last, but you finished"];

/** What the driver sees: the lights at the start, then speed, place, lap and time. `show` is called many times a second. */
export function Dashboard({ show, lap, onAgain }: { show: RefObject<((dash: Dash | null) => void) | null>; lap: Lap | null; onAgain(): void }) {
  const [dash, setDash] = useState<Dash | null>(null);
  useEffect(() => { show.current = setDash; return () => { show.current = null; }; }, [show]);
  if (!dash) return null;
  const { phase, lights, speed, time, best, place, cars } = dash;
  return (
    <>
      <div className={styles.top} role="status">
        <AnimatePresence mode="popLayout">
          {phase === "lights" && <Swapped key="lights"><Cap color="dark"><span className={styles.lights} aria-label={`${lights} of 5 lights`}>{Array.from({ length: 5 }, (_, i) => <i key={i} data-on={i < lights ? "" : undefined} />)}</span></Cap></Swapped>}
          {dash.wrecked && <Swapped key="wreck"><Cap color="red"><span className={styles.news}>Off the track!</span></Cap></Swapped>}
          {lap && !dash.wrecked && <Swapped key={lap.time}><Cap color={lap.finished === 1 || lap.record ? "yellow" : "white"}><span className={styles.news}>{lap.finished ? FINISH[lap.finished - 1] : lap.record ? "Fastest lap" : "Lap"} {!lap.finished && clock(lap.time)}</span></Cap></Swapped>}
        </AnimatePresence>
      </div>
      <div className={styles.dash}>
        {phase === "racing" && <Cap color="red"><span className={styles.big}>P{place}<small>of {cars}</small></span></Cap>}
        <Cap color="dark"><span className={styles.big} data-speed="">{Math.round(speed * 4.9)}<small>km/h</small></span></Cap>
        <Cap color="white"><span className={styles.big} data-time="">{clock(time)}<small>{phase === "done" ? "This lap" : `Lap ${Math.min(LAPS, Math.max(1, dash.lap))} of ${LAPS}`}</small></span></Cap>
        {best !== null && <Cap color="yellow"><span className={styles.big} data-time="">{clock(best)}<small>Best</small></span></Cap>}
        <AnimatePresence>{phase === "done" && <Prompt key="again" letter="R" label="Race again" onClick={onAgain} />}</AnimatePresence>
      </div>
    </>
  );
}
