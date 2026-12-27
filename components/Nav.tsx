"use client";

import { Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type CSSProperties, useEffect, useState } from "react";
import { turn } from "@/components/Turn";
import { useGo } from "@/components/useGo";
import type { SignId } from "@/lib/home/signpost";
import { play, setSound, soundOn } from "@/lib/sound";
import styles from "./Nav.module.css";

/** Every page, in the order they are listed. */
const PAGES = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Projects" },
  { href: "/playground", label: "Playground" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

/** The sign on the street sign that leads to each page, which the camera pulls back from on the way home. */
const SIGN_FOR: Record<string, SignId> = { "/work": "work", "/about": "me", "/contact": "hi" };


/** Sound on or off, as a speaker. Turned on, it snaps like two bricks pressed together; turned off, like pulling them apart. */
function SoundSwitch() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const sync = () => setOn(soundOn());
    sync();
    addEventListener("sound:change", sync);
    return () => removeEventListener("sound:change", sync);
  }, []);
  const flip = () => { const next = !on; if (next) { setSound(true); play("toggle-on"); } else { play("toggle-off"); setSound(false); } };
  return (
    <button type="button" className={styles.sound} onClick={flip} aria-pressed={on} aria-label="Sound" data-sound="quiet" style={{ "--i": PAGES.length } as CSSProperties}>
      <Volume2 size={17} strokeWidth={1.75} aria-hidden="true" data-hide={!on || undefined} />
      <VolumeX size={17} strokeWidth={1.75} aria-hidden="true" data-hide={on || undefined} />
    </button>
  );
}

/** The list of pages in the top right corner, the same on every page, with the page you are on in black. */
export function Nav() {
  const here = usePathname(), go = useGo(here);
  // While you are on a page a sign leads to, the home page is told which sign, so however you go home (the back arrow, this
  // list or the browser's back button) the street sign starts up close on that sign and the camera pulls back from it,
  // instead of building again. The home page reads it as it appears, before this is tidied away.
  useEffect(() => {
    const sign = SIGN_FOR[here], html = document.documentElement;
    if (!sign) return;
    html.dataset.arrive = sign;
    return () => { if (html.dataset.arrive === sign) delete html.dataset.arrive; };
  }, [here]);
  // The other pages' scenes are fetched ahead, once this page is at rest, so arriving at one it is already there to build.
  useEffect(() => {
    const ahead = () => {
      // The street sign too, and its pictures, for the way home.
      if (here !== "/" && here !== "/playground") void import("@/lib/home/signpost").then((m) => m.warm()).catch(() => undefined);
      if (here !== "/contact") void import("@/lib/contact/phonebox").catch(() => undefined);
      if (here !== "/about") void import("@/lib/about/meadow").catch(() => undefined);
      // The vending machine too, and the lists of parts its brick models are made from. Not from the playground, which has
      // enough to do.
      if (here !== "/work" && here !== "/playground") void import("@/lib/work/vending").then((m) => m.warm()).catch(() => undefined);
    };
    // Safari has no idle callback, so there it simply waits a while.
    const idle = typeof requestIdleCallback === "function";
    const id = idle ? requestIdleCallback(ahead, { timeout: 4000 }) : setTimeout(ahead, 2500);
    return () => { if (idle) cancelIdleCallback(id as number); else clearTimeout(id); };
  }, [here]);
  // The playground is the whole screen and has its own way out.
  if (here === "/playground") return null;
  return (
    // In the layout, not in a page, so a change of page doesn't take it away and put another in its place. Named here, not
    // in the stylesheet, which would rename it: a page turn leaves it on top, untouched (see globals.css).
    <nav className={styles.nav} aria-label="Pages" style={{ viewTransitionName: "pages" }}>
      {PAGES.map(({ href, label }, i) => (
        <Link
          key={href} href={href} transitionTypes={turn(here, href)} aria-current={href === here ? "page" : undefined} style={{ "--i": i } as CSSProperties}
          // What is built on this page is seen leaving first, then the page turns.
          onClick={(e) => go(e, href)}
          // Fetching the playground ahead would bring its whole island along for everybody.
          prefetch={href === "/playground" ? false : undefined}
        >
          {label}
        </Link>
      ))}
      <SoundSwitch />
    </nav>
  );
}
