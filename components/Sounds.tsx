"use client";

import { useEffect } from "react";
import { play, wake } from "@/lib/sound";

/** Whether a key press is typing: a printable key, or delete, in a box you can type in. */
const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || t.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea")) && (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete");
};

/**
 * The sounds the whole site makes, from one place: a tap for anything you press, and keys when you type. The audio wakes
 * on the first tap or key, as browsers ask. Other sounds, a sign being pointed at or the sound switch, are played where
 * they happen.
 */
export function Sounds() {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      wake();
      const t = e.target as HTMLElement | null;
      if (e.button === 0 && t?.closest("a, button, [role=button], summary, label") && !t.closest("[data-sound=quiet]")) play("tap");
    };
    const key = (e: KeyboardEvent) => {
      wake();
      const t = e.target as HTMLElement | null, quiet = !!t?.closest("[data-sound=quiet]");
      // Enter presses harder than a key: in a box it sends, on a link or button it goes.
      if (e.key === "Enter" && t?.matches("input, textarea, a, button")) { if (!quiet) play("press"); }
      else if (typing(e)) play("typing");
      else if (e.key === " " && t?.matches("a, button") && !quiet) play("tap");
    };
    addEventListener("pointerdown", down, { capture: true, passive: true });
    addEventListener("keydown", key, { capture: true, passive: true });
    return () => { removeEventListener("pointerdown", down, { capture: true }); removeEventListener("keydown", key, { capture: true }); };
  }, []);
  return null;
}
