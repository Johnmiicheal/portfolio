import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { Phonebox } from "@/components/contact/Phonebox";
import { Clock } from "@/components/home/Clock";
import { Mosaic } from "@/components/home/Mosaic";
import { hop, hops } from "@/components/Hop";
import { Turn } from "@/components/Turn";
import { EMAIL, LINKS } from "@/content/site";
import styles from "../centred.module.css";
import split from "./contact.module.css";

export const metadata: Metadata = {
  title: "Contact, Johnmicheal",
  description: "Email Johnmicheal, or find him on X, GitHub and LinkedIn.",
  alternates: { canonical: "/contact" },
};

/**
 * How to reach him, and what time it is where he is, so you know when to expect an answer: on the left a London phone box
 * covered in stickers, its handset hanging out of the open door; on the right the email and the other places he is.
 */
export default function Contact() {
  // The words start building as the page arrives, not after it: an arriving page is never an empty one.
  const count = hops(160, 50);
  return (
    <Turn>
    <main className={`${styles.page} ${split.split}`}>
      <div className={split.stage}><Phonebox className={split.canvas} /></div>
      <article className={`${styles.column} ${split.side}`}>
        <p className={styles.label}>Contact</p>
        <Mosaic className={styles.lead}>Say hi.</Mosaic>
        <hr className={styles.rule} />
        <ul className={styles.links}>
          <li>{hop(count, <a href={`mailto:${EMAIL}`}>{EMAIL}<ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" /></a>)}</li>
          {LINKS.map((l) => <li key={l.label}>{hop(count, <a href={l.href} target="_blank" rel="noreferrer">{l.label}<ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" /></a>)}</li>)}
        </ul>
        <div className={styles.time}><Clock /></div>
      </article>
    </main>
    </Turn>
  );
}
