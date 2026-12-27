"use client";

import { AnimatePresence, domAnimation, type Easing, type HTMLMotionProps, LazyMotion, type TargetAndTransition, type Transition, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode, Ref } from "react";
import styles from "./Brick.module.css";
import { type BrickColor, moulded } from "./plastics";

export { type BrickColor, moulded };

/** One stud pitch, in pixels. Every brick is a whole number of these wide. */
export const PITCH = 42;

// Calm springs for shape, and a hard accelerating push for the moment the studs go in.
export const MORPH: Transition = { type: "spring", duration: 0.5, bounce: 0.16 };
const PRESS_EASE: Easing = [0.6, 0, 0.8, 0.2];
const PULL_EASE: Easing = [0.3, 0.7, 0.4, 1];
const FADE: Transition = { duration: 0.2, ease: [0.23, 1, 0.32, 1] };

type Swap = Pick<HTMLMotionProps<"span">, "initial" | "animate" | "transition"> & { exit: TargetAndTransition };
/** The new brick comes in from above, lines up, then is pressed on. The old one is pulled off in one piece. */
const PRESS_ON: Swap = {
  initial: { opacity: 0, y: -44, rotate: 1.5 },
  animate: { opacity: [0, 1, 1, 1], y: [-44, -8, -8, 0], rotate: [1.5, 0.5, 0.5, 0] },
  exit: { opacity: 0, y: -40, rotate: -1.5, transition: { duration: 0.2, ease: PULL_EASE } },
  transition: { delay: 0.12, duration: 0.4, times: [0, 0.5, 0.7, 1], ease: ["easeOut", "linear", PRESS_EASE] },
};
// The server doesn't know who wants less motion and sends bricks held up in the air, so this has to say where they belong.
const JUST_FADE: Swap = { initial: { opacity: 0, y: 0, rotate: 0 }, animate: { opacity: 1, y: 0, rotate: 0 }, exit: { opacity: 0 }, transition: { duration: 0.2 } };
export const useSwap = () => (useReducedMotion() ? JUST_FADE : PRESS_ON);

/** A brick on a table, seen from a little above: a lit top with studs on it, a glossy front and the moulded edge at its foot. */
export function Skin({ studs, children }: { studs: number; children: ReactNode }) {
  return (
    <>
      <span className={styles.top} aria-hidden="true">
        {Array.from({ length: studs }, (_, i) => (
          <span key={i} className={styles.stud} style={{ left: i * PITCH }}><i className={styles.contact} /><i className={styles.wall} /><i className={styles.cap} /></span>
        ))}
      </span>
      <span className={styles.front}><span className={styles.face}>{children}</span></span>
    </>
  );
}

type ButtonProps = { color: BrickColor; studs: number; label: string; children?: ReactNode; pressed?: boolean; busy?: boolean; onClick(): void };

/** Change it and the old brick is lifted off and the new one pressed on. The button underneath stays, so it keeps the focus. */
export function BrickButton({ color, studs, label, children, pressed, busy = false, onClick }: ButtonProps) {
  const reduce = useReducedMotion() ?? false, swap = useSwap();
  return (
    <m.span className={styles.slot} style={{ width: studs * PITCH }} whileHover={reduce || busy ? undefined : { y: -3 }} exit={swap.exit} transition={MORPH}>
      <button
        className={styles.press} type="button" aria-label={label} aria-pressed={pressed} aria-disabled={busy}
        // After a click the keys belong to the person on the island again, so Space jumps instead of pressing this twice.
        onClick={(e) => { if (e.detail) e.currentTarget.blur(); if (!busy) onClick(); }}
      >
        <AnimatePresence>
          <m.span key={`${color} ${children ? "" : label}`} className={styles.brick} style={moulded(color)} {...swap}>
            <Skin studs={studs}>{children ?? label}</Skin>
          </m.span>
        </AnimatePresence>
      </button>
    </m.span>
  );
}

/** A smooth brick with words on it. No studs, so it doesn't look like something to press. */
export function Tile({ children }: { children: ReactNode }) {
  const swap = useSwap();
  return <m.span className={styles.tile} style={moulded("white")} {...swap}><Skin studs={0}>{children}</Skin></m.span>;
}

/** One small smooth brick, with no motion of its own. */
export const Cap = ({ color, children }: { color: BrickColor; children: ReactNode }) => <span className={styles.tile} data-cap="" style={moulded(color)}><Skin studs={0}>{children}</Skin></span>;

/** A few things that are put down together and taken away together. */
export function Swapped({ children, ref }: { children: ReactNode; ref?: Ref<HTMLSpanElement> }) {
  const swap = useSwap();
  return <m.span ref={ref} className={styles.together} {...swap}>{children}</m.span>;
}

/** Something you can do here. The key that does it keeps pressing itself. With `onHold` it is about how long you press: true when it goes down, false when it comes up. */
export function Prompt({ letter, label, onClick, onHold }: { letter: string; label: string; onClick?(): void; onHold?(down: boolean): void }) {
  const swap = useSwap();
  const hold = () => { if (!onHold) return; onHold(true); addEventListener("pointerup", () => onHold(false), { once: true }); };
  return (
    <m.span className={styles.prompt} {...swap}>
      <button className={styles.press} type="button" onPointerDown={hold} onClick={(e) => { e.currentTarget.blur(); onClick?.(); }}>
        <span className={styles.tapping} aria-hidden="true"><Cap color="white">{letter}</Cap></span>
        <Cap color="yellow">{label}</Cap>
      </button>
    </m.span>
  );
}

/** The brick on top of a stack. It goes on last, and swaps the same way a button does. */
export function Lid({ name, color, studs, children }: { name: string; color: BrickColor; studs: number; children: ReactNode }) {
  const swap = useSwap();
  return (
    <div className={styles.lid}>
      <AnimatePresence>
        <m.div key={name} className={styles.brick} style={moulded(color)} {...swap} transition={{ ...swap.transition, delay: 0.26 }}><Skin studs={studs}>{children}</Skin></m.div>
      </AnimatePresence>
    </div>
  );
}

/**
 * A brick in a stack. Its top is hidden under the brick above it. `order` counts from the bottom, because that is where
 * building starts: each one comes down, lines up, and is pushed until it clicks.
 */
export function Row({ order, color = "white", bare, children }: { order: number; color?: BrickColor; bare?: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <m.div
      className={styles.row} data-bare={bare ? "" : undefined} style={{ ...moulded(color), zIndex: order }}
      initial={reduce ? { opacity: 0, y: 0 } : { opacity: 0, y: -34 }}
      animate={reduce ? { opacity: 1, y: 0 } : { opacity: [0, 1, 1, 1], y: [-34, -8, -8, 0] }}
      transition={reduce ? { duration: 0.2 } : { delay: Math.min(order, 9) * 0.035, duration: 0.36, times: [0, 0.52, 0.7, 1], ease: ["easeOut", "linear", PRESS_EASE] }}
    >
      <Skin studs={0}>{children}</Skin>
    </m.div>
  );
}

const ART = {
  on: ["...#....", "..##.#..", "####..#.", "####..#.", "####..#.", "..##.#..", "...#...."],
  off: ["...#....", "..##....", "####.#.#", "####..#.", "####.#.#", "..##....", "...#...."],
  next: ["#..", ".#.", "..#", ".#.", "#.."],
  back: ["..#", ".#.", "#..", ".#.", "..#"],
  shut: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  /** Folds out, folds in. */
  up: ["..#..", ".###.", "#####"],
  down: ["#####", ".###.", "..#.."],
  /** Arrow keys. */
  left: ["..#", ".##", "###", ".##", "..#"],
  right: ["#..", "##.", "###", "##.", "#.."],
  under: ["#####", ".###.", "..#.."],
};

/** Drawn in squares, which is the only way bricks can draw. */
export const Pixels = ({ art, size = 3 }: { art: keyof typeof ART; size?: number }) => {
  const rows = ART[art], wide = rows[0]!.length;
  return (
    <svg width={wide * size} height={rows.length * size} viewBox={`0 0 ${wide} ${rows.length}`} fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) => [...row].map((cell, x) => cell === "#" && <rect key={`${x} ${y}`} x={x} y={y} width={1} height={1} />))}
    </svg>
  );
};

export function SpeakerIcon({ on }: { on: boolean }) {
  const reduce = useReducedMotion() ?? false;
  const layer = (shown: boolean, art: "on" | "off") => (
    <m.span className={styles.layer} initial={false} animate={{ opacity: shown ? 1 : 0, scale: shown || reduce ? 1 : 0.9 }} transition={FADE}><Pixels art={art} /></m.span>
  );
  return <>{layer(on, "on")}{layer(!on, "off")}</>;
}

export const BrickMotion = ({ children }: { children: ReactNode }) => <LazyMotion features={domAnimation} strict>{children}</LazyMotion>;
