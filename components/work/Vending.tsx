"use client";

import { useEffect, useRef, useState } from "react";
import type { ModelId } from "@/lib/bricks/models";
import { onLeave } from "@/lib/leave";
import type { Stocked, Vending as Machine } from "@/lib/work/vending";
import styles from "./Vending.module.css";

export type { Stocked };

/** A slot's code: rows A to E, three across. */
const code = (i: number) => "ABCDE"[Math.floor(i / 3)]! + ((i % 3) + 1);

/**
 * The right side of the work page: a vending machine built in bricks, with every project in it as its brick model. It
 * stays put while the projects scroll by, and shows whichever is being read. Clicking a slot vends that project and takes
 * the page to it; pointing at one lights its card in the wall. From the keyboard, the same list is there as buttons, which
 * can't be seen: Tab to one shows it on the machine, Enter vends it.
 */
export function Vending({ projects }: { projects: readonly Stocked[] }) {
  const canvas = useRef<HTMLCanvasElement>(null), machine = useRef<Machine | null>(null);
  const [now, setNow] = useState<ModelId>(projects[0]!.slug), wanted = useRef(now);
  // A project vended, while the page scrolls to it: the ones passed on the way aren't shown.
  const going = useRef<ModelId | null>(null), lit = useRef<ModelId | null>(null);

  const go = useRef((slug: ModelId) => {
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    going.current = slug;
    // Done once it gets there; or the scrolling stops short of it; or it takes too long; or you scroll yourself, and then
    // whatever you scroll past is shown again.
    const done = () => {
      if (going.current === slug) going.current = null;
      removeEventListener("wheel", done); removeEventListener("touchstart", done); removeEventListener("keydown", done);
    };
    addEventListener("wheel", done, { passive: true }); addEventListener("touchstart", done, { passive: true }); addEventListener("keydown", done);
    if (smooth) addEventListener("scrollend", done, { once: true });
    setTimeout(done, 1500);
    const card = document.getElementById(slug);
    card?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
    // The card it was vended for answers: a moment's lift, so the eye lands on it.
    if (card) { card.removeAttribute("data-vended"); void card.offsetWidth; card.setAttribute("data-vended", ""); }
    wanted.current = slug; setNow(slug);
  });
  /** Lights one card in the wall, and no other. */
  const point = useRef((slug: ModelId | null) => {
    if (lit.current) document.getElementById(lit.current)?.removeAttribute("data-lit");
    lit.current = slug;
    if (slug) document.getElementById(slug)?.setAttribute("data-lit", "");
  });

  // Made once. Whatever is being read by the time it is ready is what it shows first.
  useEffect(() => {
    let gone = false, made: Machine | null = null, noLeave = () => {};
    const build = async (tries: number): Promise<void> => {
      try {
        const { createVending } = await import("@/lib/work/vending");
        if (gone || !canvas.current) return;
        const m = await createVending(canvas.current, {
          font: getComputedStyle(document.body).getPropertyValue("--font-label"), still: matchMedia("(prefers-reduced-motion: reduce)").matches,
          projects, onPoint: (slug) => point.current(slug), onVend: (slug) => go.current(slug),
        });
        if (gone) { m.dispose(); return; }
        made = machine.current = m; m.reading(wanted.current);
        // Seen lifting away before the page turns.
        noLeave = onLeave(() => m.leave());
      } catch (e) {
        if (gone) return;
        if (tries > 0) { await new Promise((r) => setTimeout(r, 500)); return build(tries - 1); }
        // Without the machine the page still works: the projects are all there in the wall.
        console.error("The vending machine could not be built.", e);
      }
    };
    void build(1);
    return () => { gone = true; noLeave(); made?.dispose(); machine.current = null; };
  }, [projects]);
  useEffect(() => { wanted.current = now; machine.current?.reading(now); }, [now]);

  // The one in a thin band across the middle of the screen is the one being read. With two columns there can be two in the
  // band at once: then it stays with the one it had if that is still there, and otherwise takes the one nearest the middle.
  useEffect(() => {
    const inBand = new Set<string>();
    const read = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) inBand.add(e.target.id); else inBand.delete(e.target.id); }
      if (going.current) { if (!inBand.has(going.current)) return; going.current = null; }
      if (!inBand.size || inBand.has(wanted.current)) return;
      const nearest = [...inBand].map((id) => { const r = document.getElementById(id)!.getBoundingClientRect(); return [id, Math.abs((r.top + r.bottom) / 2 - innerHeight / 2)] as const; }).sort((a, b) => a[1] - b[1])[0]![0];
      setNow(nearest as ModelId);
    }, { rootMargin: "-45% 0px -45% 0px" });
    for (const p of projects) { const el = document.getElementById(p.slug); if (el) read.observe(el); }
    return () => read.disconnect();
  }, [projects]);

  // Pointing at a card on the wall shows it on the machine, as pointing at its slot does; leaving it, the machine goes back
  // to whichever is being read.
  useEffect(() => {
    const slugs = new Set<string>(projects.map((p) => p.slug));
    let over: string | null = null;
    const find = (e: Event) => { const li = (e.target as Element | null)?.closest?.("li[id]"); return li && slugs.has(li.id) ? li.id : null; };
    const enter = (e: Event) => { const id = find(e); if (id === over) return; over = id; machine.current?.reading((id as ModelId | null) ?? wanted.current); };
    document.addEventListener("pointerover", enter);
    return () => document.removeEventListener("pointerover", enter);
  }, [projects]);

  const shown = projects.find((p) => p.slug === now)!;
  // With the machine there, a button vends; without it (it didn't load, or it is still coming), it just goes to the project.
  const pick = (slug: ModelId) => { if (machine.current) machine.current.vend(slug); else go.current(slug); };

  return (
    <aside className={styles.side}>
      <figure className={styles.stand}>
        <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
        <figcaption>{shown.name}, in {shown.pieces} pieces</figcaption>
      </figure>
      <nav aria-label="Projects" className={styles.codes}>
        <ol>
          {projects.map((p, i) => (
            <li key={p.slug}>
              <button type="button" aria-current={p.slug === now || undefined} onClick={() => pick(p.slug)} onFocus={() => { machine.current?.reading(p.slug); point.current(p.slug); }} onBlur={() => { machine.current?.reading(now); point.current(null); }}>
                {code(i)}: {p.name}, {p.pieces} pieces
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </aside>
  );
}
