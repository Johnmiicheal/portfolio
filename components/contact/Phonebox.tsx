"use client";

import { useEffect, useRef } from "react";
import { EMAIL } from "@/content/site";
import { onLeave } from "@/lib/leave";

/** The phone box on the contact page. Clicking the handset hanging out of it starts an email. */
export function Phonebox({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false, made: { dispose(): void } | null = null, noLeave = () => {};
    // If it can't be built the first time (a picture that didn't arrive, say), it is tried once more before giving up,
    // and giving up is said out loud rather than leaving an empty space with no reason.
    const build = async (tries: number): Promise<void> => {
      try {
        const { createPhonebox } = await import("@/lib/contact/phonebox");
        if (gone || !canvas.current) return;
        const box = await createPhonebox(canvas.current, {
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
          onCall: () => { location.href = `mailto:${EMAIL}`; },
        });
        // Seen lifting away before the page turns.
        if (gone) box.dispose(); else { made = box; noLeave = onLeave(() => box.leave()); }
      } catch (e) {
        if (gone) return;
        if (tries > 0) { await new Promise((r) => setTimeout(r, 500)); return build(tries - 1); }
        console.error("The phone box could not be built.", e);
      }
    };
    void build(1);
    return () => { gone = true; noLeave(); made?.dispose(); };
  }, []);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
