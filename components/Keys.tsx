"use client";

import { AnimatePresence } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { Cap, Pixels, Swapped } from "./Brick";
import styles from "./Keys.module.css";

/** A key as a brick. It shows you what to do by pressing itself, and lights up when you do it. */
function Key({ down, beat = 0, wide, children }: { down?: boolean; beat?: number; wide?: boolean; children: ReactNode }) {
  return <span className={styles.key} data-down={down ? "" : undefined} data-wide={wide ? "" : undefined} style={{ animationDelay: `${beat * 0.34}s` }}><Cap color={down ? "yellow" : "white"}>{children}</Cap></span>;
}

const ARROWS = [["up", "ArrowUp", "KeyW"], ["left", "ArrowLeft", "KeyA"], ["under", "ArrowDown", "KeyS"], ["right", "ArrowRight", "KeyD"]] as const;
/** Long enough to try both, and then out of the way. */
const LINGER = 9000;

/** The keys for the car or a boat, for as long as it takes to read them. Mount it again and it shows again. */
export function DrivingLesson({ boat = false }: { boat?: boolean }) {
  const [down, setDown] = useState<ReadonlySet<string>>(new Set()), [over, setOver] = useState(false);
  useEffect(() => {
    const press = (e: KeyboardEvent) => setDown((d) => new Set(d).add(e.code)), lift = (e: KeyboardEvent) => setDown((d) => { const next = new Set(d); next.delete(e.code); return next; });
    addEventListener("keydown", press); addEventListener("keyup", lift);
    const end = setTimeout(() => setOver(true), 9000);
    return () => { clearTimeout(end); removeEventListener("keydown", press); removeEventListener("keyup", lift); };
  }, []);
  return (
    <AnimatePresence>
      {!over && (
        <Swapped key="drive">
          <span className={styles.arrows} role="img" aria-label={`${boat ? "Sail" : "Drive"} with the arrow keys or W, A, S and D`}>
            {ARROWS.map(([art, ...codes], i) => <Key key={art} beat={i} down={codes.some((c) => down.has(c))}><Pixels art={art} size={3} /></Key>)}
          </span>
          <Cap color="yellow">{boat ? "Sail" : "Drive"}</Cap><span className={styles.gap} />
          {!boat && <><Key wide down={down.has("Space")}>Space</Key><Cap color="yellow">Drift</Cap><span className={styles.gap} /></>}
          <Key down={down.has("KeyF")}>F</Key><Cap color="yellow">Horn</Cap><span className={styles.gap} />
          <Key down={down.has("KeyE")}>E</Key><Cap color="yellow">Get out</Cap>
        </Swapped>
      )}
    </AnimatePresence>
  );
}

/** The keys to press next. First how to walk, and once you can, what else there is. */
export function Lesson({ walked, holding, busy }: { walked: boolean; holding: boolean; /** The same keys are doing something better right now. */ busy: boolean }) {
  const [down, setDown] = useState<ReadonlySet<string>>(new Set()), [tried, setTried] = useState<ReadonlySet<string>>(new Set()), [over, setOver] = useState(false);
  useEffect(() => {
    const press = (e: KeyboardEvent) => { setDown((d) => new Set(d).add(e.code)); setTried((t) => t.has(e.code) ? t : new Set(t).add(e.code)); };
    const lift = (e: KeyboardEvent) => setDown((d) => { const next = new Set(d); next.delete(e.code); return next; });
    const none = () => setDown(new Set());
    addEventListener("keydown", press); addEventListener("keyup", lift); addEventListener("blur", none);
    return () => { removeEventListener("keydown", press); removeEventListener("keyup", lift); removeEventListener("blur", none); };
  }, []);
  useEffect(() => { if (!walked) return; const end = setTimeout(() => setOver(true), LINGER); return () => clearTimeout(end); }, [walked]);

  return (
    <AnimatePresence mode="popLayout">
      {holding && <Swapped key="turn"><Key down={down.has("KeyR")}>R</Key><Cap color="yellow">Turn it</Cap></Swapped>}
      {!holding && !walked && (
        <Swapped key="walk">
          <span className={styles.arrows} role="img" aria-label="Walk with the arrow keys or W, A, S and D">
            {ARROWS.map(([art, ...codes], i) => <Key key={art} beat={i} down={codes.some((c) => down.has(c))}><Pixels art={art} size={3} /></Key>)}
          </span>
          <Cap color="yellow">Walk</Cap>
        </Swapped>
      )}
      {!holding && !busy && walked && !over && !tried.has("Space") && <Swapped key="jump"><Key wide down={down.has("Space")}>Space</Key><Cap color="yellow">Jump</Cap></Swapped>}
      {!holding && !busy && walked && !over && !tried.has("KeyF") && <Swapped key="kick"><Key beat={2} down={down.has("KeyF")}>F</Key><Cap color="yellow">Kick</Cap></Swapped>}
    </AnimatePresence>
  );
}
