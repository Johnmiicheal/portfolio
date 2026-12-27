"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { turn } from "@/components/Turn";
import { hasLeavers, leave } from "@/lib/leave";

/**
 * For a link to another page: what is built on this one is seen leaving first, then the page turns (see `lib/leave.ts`).
 * A click that opens the link somewhere else (a new tab, a new window) is left to the browser, and so is every click when
 * there is nothing here to see off.
 */
export function useGo(here: string) {
  const router = useRouter();
  return (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (href === here) { e.preventDefault(); return; }
    if (!hasLeavers()) return;
    e.preventDefault();
    void leave(href).then((went) => { if (went) router.push(href, { transitionTypes: turn(here, href) }); });
  };
}
