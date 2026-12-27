"use client";

import { memo, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { LABELS, PAGES, type PartsLists, TITLES } from "@/content/book";
import { CAREER, EMAIL, FEATURED, GREYNOTE, LINKS, LUA, MORE } from "@/content/site";
import type { ModelId } from "@/lib/bricks/models";
import type { SetId } from "@/lib/bricks/town";
import { BrickIcon } from "./BrickIcon";
import { BrickButton, type BrickColor, Lid, Pixels, Row } from "./Brick";
import { COLORS } from "./plastics";
import styles from "./Booklet.module.css";

export type Page = SetId | "contents";

/** Nine studs across, like the widest brick in the set. */
const STUDS = 9;
const KIND = (id: Page) => id === "contents" ? "Pick a place" : id === "about" ? "The one in the sunglasses" : id === "career" ? "Oldest at the bottom" : id === "mailbox" ? "I read everything" : "Project";

const away = { target: "_blank", rel: "noreferrer" } as const;

/** Says where the link goes before you follow it. */
function leadsTo(name: string, href: string) {
  if (/youtu\.?be/.test(href)) return `Watch ${name}`;
  return href.includes("github.com") ? "See it on GitHub" : `Open ${name}`;
}

// Rows are numbered from the bottom of the stack, which is the order they are put down in.

const Link = ({ order, href, color, children }: { order: number; href: string; color: BrickColor; children: ReactNode }) => (
  <Row order={order} color={color} bare><a className={styles.link} href={href} {...(href.startsWith("mailto") ? {} : away)}><span>{children}</span><Pixels art="next" size={3} /></a></Row>
);

/** Whether the open page is folded out, and the slider that pulls its model apart. */
type Open = { more: boolean; onMore(): void; apart: ReactNode };

/** What you only see if you ask for it. The brick under it folds it out. */
function Fold({ more, onMore, apart, label, children }: Open & { label: string; children: ReactNode }) {
  return (
    <>
      <div className={styles.fold} data-open={more ? "" : undefined} inert={!more}><div>{children}{apart}</div></div>
      <div className={styles.toggle}>
        <Row order={1} color="dark" bare>
          <button className={styles.link} type="button" aria-expanded={more} onClick={onMore}><span>{more ? "Fold it up" : label}</span><Pixels art={more ? "down" : "up"} size={3} /></button>
        </Row>
      </div>
    </>
  );
}

function Project({ id, parts, open }: { id: ModelId; parts: PartsLists; open: Open }) {
  const featured = FEATURED.find((p) => p.slug === id), project = featured ?? MORE.find((p) => p.slug === id)!, { total, most } = parts[id];
  return (
    <>
      <Row order={6}><p>{project.what}</p></Row>
      <Link order={5} href={project.href} color="green">{leadsTo(LABELS[id], project.href)}</Link>
      <Fold {...open} label="Look closer">
        <Row order={4} color="dark" bare>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.picture} src={`/work/${featured ? id : `${id}-1`}.webp`} alt="" width={1000} height={625} loading="lazy" decoding="async" />
        </Row>
        <Row order={3}>
          <h3>{total} pieces</h3>
          <ul className={styles.parts}>
            {/* Drawn only when asked for. All of them at once would triple the size of the document. */}
            {open.more && most.map((piece) => (
              <li key={`${piece.kind} ${piece.color} ${piece.w} ${piece.d} ${piece.h}`}><BrickIcon {...piece} /><span>{piece.count}x</span></li>
            ))}
          </ul>
        </Row>
      </Fold>
    </>
  );
}

const About = ({ open }: { open: Open }) => (
  <>
    <Row order={3}>
      <p>
        I’m a senior platform engineer at <a href={LUA} {...away}>Lua AI</a>, the operating system for AI agents. I was the founding engineer at{" "}
        <a href={GREYNOTE} {...away}>Greynote</a>, where I led seven school apps from architecture to launch.
      </p>
    </Row>
    <Fold {...open} label="What I’m playing">
      <Row order={2}><p>GTA&nbsp;6, Phantom Blade Zero, Silver Palace, 007 First Light and Control Resonant.</p></Row>
    </Fold>
  </>
);

const JOBS: Record<string, BrickColor> = { "Lua AI (YC F25)": "dark", "Stealth AI Startup": "white", Greynote: "amber", "3Line": "maroon", "Nottingham Trent University": "magenta", "Covenant University": "purple" };
const Career = ({ open }: { open: Open }) => (
  <>
    <Row order={9}><p>What came first is at the bottom, so it holds up everything after it. Climb it, or pull a job out and see.</p></Row>
    <Fold {...open} label="Every step">
      {CAREER.toReversed().map((row, i) => (
        <Row key={row.name} order={8 - i} color={JOBS[row.name]}>
          <div className={styles.job}><strong>{row.name}</strong><span>{row.when}</span><span>{row.what}</span></div>
        </Row>
      ))}
    </Fold>
  </>
);

const Contact = () => (
  <>
    <Row order={3}><p>Write to me about work, bricks or games.</p></Row>
    <Link order={2} href={`mailto:${EMAIL}`} color="green">Send me an email</Link>
    <div className={styles.side}>{LINKS.map((link, i) => <Link key={link.label} order={1} href={link.href} color={(["dark", "white", "azure"] as const)[i]!}>{link.label}</Link>)}</div>
  </>
);

function body(id: SetId, parts: PartsLists, open: Open): ReactNode {
  if (id === "about") return <About open={open} />;
  if (id === "career") return <Career open={open} />;
  if (id === "mailbox") return <Contact />;
  return <Project id={id} parts={parts} open={open} />;
}

type Props = {
  page: Page | null; parts: PartsLists; found: readonly SetId[]; apart: number; model: boolean;
  onTurn(page: Page | null): void; onApart(amount: number): void; ref: RefObject<HTMLElement | null>;
};

const FOLDED: Open = { more: false, onMore() {}, apart: null };
/** Every page is in the document, so it reads without the bricks too. Only the open one is built. */
const Sheets = memo(function Sheets({ shown, times, parts, found, open, onTurn }: Pick<Props, "parts" | "found" | "onTurn"> & { shown: Page; times: number; open: Open }) {
  return (
    <>
      <article hidden={shown !== "contents"} key={shown === "contents" ? `contents ${times}` : "contents"}>
        <ol className={styles.wall}>
          {PAGES.map((id, i) => (
            <li key={id}>
              <Row order={PAGES.length - i} color={COLORS[id]} bare>
                <a href={`#${id}`} data-found={found.includes(id) ? "" : undefined} onClick={(e) => { e.preventDefault(); onTurn(id); }}>{LABELS[id]}</a>
              </Row>
            </li>
          ))}
        </ol>
      </article>
      {PAGES.map((id) => <article key={shown === id ? `${id} ${times}` : id} hidden={shown !== id} aria-label={TITLES[id]}>{body(id, parts, shown === id ? open : FOLDED)}</article>)}
    </>
  );
});

/** The instructions that came with the set, built out of the set. It stacks up out of its own button, and stays small until you ask for more. */
export function Booklet({ page, parts, found, apart, model, onTurn, onApart, ref }: Props) {
  const sheet = useRef<HTMLDivElement>(null);
  // The last page stays in view while the booklet goes away. Every opening is a new stack.
  const [shown, setShown] = useState<Page>("contents"), [open, setOpen] = useState(false), [times, setTimes] = useState(0), [more, setMore] = useState(false);
  if (page && page !== shown) { setShown(page); setMore(false); }
  if (!!page !== open) { setOpen(!!page); if (page) setTimes(times + 1); else setMore(false); }
  useEffect(() => { sheet.current?.scrollTo(0, 0); }, [shown]);

  const at = shown === "contents" ? -1 : PAGES.indexOf(shown);
  const slider = model && (
    <Row order={2} bare>
      <label className={styles.apart}><span>Pull apart</span><input type="range" min={0} max={1} step={0.01} value={apart} onChange={(e) => onApart(Number(e.target.value))} /></label>
    </Row>
  );
  return (
    <aside ref={ref} className={styles.booklet} data-open={page ? "" : undefined} aria-label="Booklet" inert={!page}>
      <Lid key={times} name={shown} color={at < 0 ? "yellow" : COLORS[shown as SetId]} studs={STUDS}>
        <h2 className={styles.title}>{at < 0 ? "Booklet" : TITLES[shown as SetId]}<small>{KIND(shown)}</small></h2>
      </Lid>
      <div ref={sheet} className={styles.sheet}>
        <Sheets shown={shown} times={times} parts={parts} found={found} onTurn={onTurn} open={{ more, onMore: () => { setMore(!more); if (more) onApart(0); }, apart: slider }} />
      </div>
      <nav aria-label="Pages">
        <BrickButton color="white" studs={2} label="Previous page" busy={at < 0} onClick={() => onTurn(at <= 0 ? "contents" : PAGES[at - 1]!)}><Pixels art="back" size={4} /></BrickButton>
        <BrickButton color="yellow" studs={3} label={at < 0 ? "Places" : `${at + 1} of ${PAGES.length}`} onClick={() => onTurn("contents")} />
        <BrickButton color="white" studs={2} label="Next page" busy={at === PAGES.length - 1} onClick={() => onTurn(PAGES[at + 1]!)}><Pixels art="next" size={4} /></BrickButton>
        <BrickButton color="dark" studs={2} label="Close the booklet" onClick={() => onTurn(null)}><Pixels art="shut" size={4} /></BrickButton>
      </nav>
    </aside>
  );
}
