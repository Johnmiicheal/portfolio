"use client";

import { useEffect, useState } from "react";
import styles from "./Clock.module.css";

const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

/** What time it is where he is. Only once the page is in a browser, so the page and the clock never disagree. */
export function Clock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setNow(TIME.format(new Date()));
    tick();
    const every = setInterval(tick, 20_000);
    return () => clearInterval(every);
  }, []);
  return (
    <p className={styles.clock}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M8 4.5V8l2.4 1.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      <span>{now ?? "--:--"} in the UK</span>
    </p>
  );
}
