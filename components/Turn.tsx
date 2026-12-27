import { type ReactNode, ViewTransition } from "react";

/** The pages in the order they are listed, which is the order they lie in, left to right. */
const ORDER = ["/", "/work", "/playground", "/about", "/contact"];

/**
 * How a page is turned to, given to a link or to router.push. The home page is the table everything lies on: going from it
 * to any page, that page comes up over it like a sheet laid down; going back to it, the sheet drops away and it is there
 * underneath. Between two other pages, the new one slides in over the old from the side it lies on: from the right for a
 * page further down the list, from the left for one further up.
 */
export const turn = (from: string, to: string): string[] =>
  ["turn", to === "/" ? "down" : from === "/" ? "up" : ORDER.indexOf(to) < ORDER.indexOf(from) ? "left" : "right"];
/** A turn from a page that isn't the home page to one further on. */
export const TURN = ["turn", "right"];

/**
 * Wraps a page so that leaving it and arriving at it are seen: see `turn`. The look is in globals.css. A change of page
 * that says nothing about itself, the browser's own back and forward, fades from one to the other.
 */
export function Turn({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="turn-in" exit="turn-out" default="none">
      {children}
    </ViewTransition>
  );
}
