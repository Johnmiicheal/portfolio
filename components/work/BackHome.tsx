"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "@/components/Nav.module.css";
import { turn } from "@/components/Turn";
import { useGo } from "@/components/useGo";

/** The pages a sign on the street sign leads to, which are the ones with a way back to it. */
const WITH_A_WAY_BACK = ["/work", "/about", "/contact"];

/**
 * The round button back to the home page, in the same place on every page that has one. It belongs to the site, not to a
 * page (it is in the layout, beside `Nav`), so going from one page to another it is not taken away and put back: it stays
 * exactly where it is while the page changes under it. The street sign pulls back from the sign that leads here (see `Nav`).
 */
export function BackHome() {
  const here = usePathname(), go = useGo(here);
  if (!WITH_A_WAY_BACK.includes(here)) return null;
  return (
    // Named here, not in the stylesheet, which would rename it. What is built on the page is seen leaving before it turns.
    <Link href="/" className={styles.back} aria-label="Back home" transitionTypes={turn(here, "/")} style={{ viewTransitionName: "back" }} onClick={(e) => go(e, "/")}>
      <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
    </Link>
  );
}
