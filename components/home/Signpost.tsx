"use client";

import { ArrowUpRight, Check, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Copy, Gamepad2, Mail, Moon, Sun, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { turn } from "@/components/Turn";
import { EMAIL, LINKS } from "@/content/site";
import type { Intro, SignId, Signpost as Post } from "@/lib/home/signpost";
import { onLeave } from "@/lib/leave";
import { play } from "@/lib/sound";
import styles from "./Signpost.module.css";

/** Where each sign goes, and what it says it does when you point at it. */
const SIGNS: Record<Exclude<SignId, "me">, { href: string; says: string }> = {
  work: { href: "/work", says: "See the work" },
  play: { href: "/playground", says: "Enter the playground" },
  // The street sign on the back, for whoever turns it round. Before the traffic light, which comes last so that from the
  // keyboard, its card for saying hi is the next thing Tab goes to.
  about: { href: "/about", says: "About me" },
  hi: { href: "/contact", says: "Say hi" },
};
/** The sign the camera flies in at on the way to each page, when the page is picked from the list and not from a sign. */
const LEADS_TO: Record<string, SignId> = { "/work": "work", "/playground": "play", "/about": "me", "/contact": "hi" };
/**
 * How long the card for saying hi waits, once the pointer is on neither it nor the traffic light, before it goes: long
 * enough to step from one to the other across their edges, too short to notice as a wait.
 */
const GRACE = 70;
/** If the instructions haven't started by then, the page shows itself anyway. */
const GIVE_UP = 7000;
const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "numeric", second: "numeric", hour12: false });

/** Lets the words in: the street sign has been put together, or isn't going to be. */
function letIn() {
  const html = document.documentElement;
  if (!("intro" in html.dataset)) return;
  delete html.dataset.intro;
  dispatchEvent(new Event("intro:settle"));
}

/** London's weather now, from Open-Meteo, which needs no key. Just the coordinates of London go with the request. */
type Weather = { temperature: number; feels: number; code: number; day: boolean };
async function londonWeather(): Promise<Weather | null> {
  try {
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=51.5072&longitude=-0.1276&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=Europe%2FLondon");
    if (!r.ok) return null;
    const { current: c } = await r.json();
    return { temperature: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), code: c.weather_code, day: c.is_day === 1 };
  } catch { return null; }
}
/** The weather's icon, from the code the forecast gives it. */
function iconOf({ code, day }: Weather): LucideIcon {
  if (code === 0) return day ? Sun : Moon;
  if (code <= 2) return day ? CloudSun : CloudMoon;
  if (code === 3) return Cloud;
  if (code <= 48) return CloudFog;
  if (code <= 57) return CloudDrizzle;
  if (code <= 67 || (code >= 80 && code <= 82)) return CloudRain;
  if (code <= 77 || code === 85 || code === 86) return CloudSnow;
  return CloudLightning;
}

/**
 * A clock on London time, ticking every second, its face a two by two brick seen from above: the four studs mark twelve,
 * three, six and nine, and a fifth in the middle holds the hands.
 */
function Dial({ on }: { on: boolean }) {
  const [now, setNow] = useState<[number, number, number]>([0, 0, 0]);
  useEffect(() => {
    if (!on) return;
    const tick = () => { const [h, m, s] = TIME.format(new Date()).split(":").map(Number) as [number, number, number]; setNow([h, m, s]); };
    tick();
    const every = setInterval(tick, 1000);
    return () => clearInterval(every);
  }, [on]);
  // Rounded, so the page drawn on the server and the one in the browser agree to the last digit.
  const [h, m, s] = now, at = (turn: number, length: number) => [Math.round((32 + Math.sin(turn * Math.PI * 2) * length) * 100) / 100, Math.round((32 - Math.cos(turn * Math.PI * 2) * length) * 100) / 100] as const;
  const hand = (turn: number, length: number, width: number, color: string) => {
    const [x, y] = at(turn, length);
    return <line x1="32" y1="32" x2={x} y2={y} stroke={color} strokeWidth={width} strokeLinecap="round" />;
  };
  const stud = (cx: number, cy: number, r: number) => (
    <g key={`${cx},${cy}`}>
      <circle cx={cx} cy={cy + 0.8} r={r} fill="#060607" />
      <circle cx={cx} cy={cy} r={r} fill="#232327" />
      <path d={`M ${cx - r * 0.62} ${cy - r * 0.35} A ${r * 0.72} ${r * 0.72} 0 0 1 ${cx + r * 0.62} ${cy - r * 0.35}`} fill="none" stroke="#3a3a40" strokeWidth="1.1" strokeLinecap="round" />
    </g>
  );
  return (
    <svg className={styles.dial} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="1" y="1" width="62" height="62" rx="15" fill="#18181b" stroke="#2a2a2e" strokeWidth="1" />
      {[[32, 8.5], [55.5, 32], [32, 55.5], [8.5, 32]].map(([x, y]) => stud(x!, y!, 4.6))}
      {Array.from({ length: 12 }, (_, i) => { if (i % 3 === 0) return null; const [x1, y1] = at(i / 12, 23.5), [x2, y2] = at(i / 12, 26); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#55555b" strokeWidth="1.2" strokeLinecap="round" />; })}
      {hand(((h % 12) + m / 60) / 12, 13, 3.2, "#f4f4f0")}
      {hand((m + s / 60) / 60, 19.5, 2.2, "#f4f4f0")}
      {hand(s / 60, 21, 1.1, "#ff8a3d")}
      {stud(32, 32, 3.2)}
      <circle cx="32" cy="32" r="1.3" fill="#ff8a3d" />
    </svg>
  );
}

/**
 * The whole of the home page: a LEGO street sign that is the way to everywhere else. Every time the page comes up, it is
 * put together in front of them, the way building instructions would, before it settles and lets the words in. Pointed
 * at, the arrow shows the playground and the traffic light shows the time and weather in London. Chosen, a sign is flown
 * into before the page changes. The links are real links underneath, for the keyboard and for screen readers.
 */
export function Signpost() {
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null), post = useRef<Post | null>(null), router = useRouter();
  // The sign being pointed at, and where the pointer is; from the keyboard there is no pointer, and the label keeps to the sign.
  const [tip, setTip] = useState<{ id: SignId; at?: { x: number; y: number } } | null>(null);
  const [waiting, setWaiting] = useState(true);
  const [weather, setWeather] = useState<Weather | null>(null), leaving = useRef(false), pointed = useRef<SignId | null>(null);
  // The card for saying hi, out of the traffic light while it is pointed at; and whether the email has just been copied from it.
  const [hello, setHello] = useState(false), [copied, setCopied] = useState(false), card = useRef<HTMLDivElement>(null);
  // What a click on a sign does, for the keyboard's links to do too; and the traffic light's own link.
  const choose = useRef<((id: SignId) => Promise<void>) | null>(null), hiLink = useRef<HTMLAnchorElement>(null);
  // Off the traffic light, it goes, unless the pointer has stepped up onto the card itself: the street sign may only hear
  // that the pointer has left it a moment after the card hears it has arrived, so the card says whether it is on it.
  const shutting = useRef(0), onCard = useRef(false);
  const openHello = () => { clearTimeout(shutting.current); setHello(true); };
  const shutHello = (after = 0) => { clearTimeout(shutting.current); shutting.current = window.setTimeout(() => setHello(false), after); };
  useEffect(() => {
    if (!hello) return;
    // A click anywhere else closes it, and so does Escape, putting the keyboard back on the traffic light.
    const away = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node) && !(e.target instanceof HTMLCanvasElement && pointed.current === "hi")) shutHello(); };
    const key = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (card.current?.contains(document.activeElement)) hiLink.current?.focus(); shutHello(); };
    addEventListener("pointerdown", away, true); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("keydown", key); };
  }, [hello]);
  useEffect(() => () => clearTimeout(shutting.current), []);
  // Copied again before the tick has gone, it stays the full time from the latest copy. If the browser won't allow it, the
  // address is there to select by hand, and nothing claims it was copied.
  const copiedFor = useRef(0);
  const copy = () => {
    void navigator.clipboard?.writeText(EMAIL).then(() => {
      play("success"); setCopied(true);
      clearTimeout(copiedFor.current);
      copiedFor.current = window.setTimeout(() => setCopied(false), 1600);
    }, () => undefined);
  };
  // Coming back from another page, there was no fresh load to set it up, so it is set here, before anything is drawn.
  // Leaving halfway through, the other pages mustn't be left waiting for it.
  // Back from the work page, the camera pulls back from the sign you left by instead; otherwise the instructions play.
  const arriving = useRef<SignId | null>(null);
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (arriving.current) delete html.dataset.intro;
    else if (html.dataset.arrive) { arriving.current = html.dataset.arrive as SignId; delete html.dataset.arrive; delete html.dataset.intro; }
    else if ("motion" in html.dataset) html.dataset.intro = "";
    // Coming back, the sign clears in once it has a picture (see the stylesheet); said here, before anything is drawn.
    if (arriving.current && canvas.current) canvas.current.dataset.arriving = "";
    return () => { delete html.dataset.intro; delete html.dataset.leaving; };
  }, []);
  // Started as soon as the page is in, not once the page has finished turning: the turn shows the new page live, so the
  // street sign is built and drawn while it turns rather than popping in after.
  useLayoutEffect(() => {
    let gone = false;
    // Leaving for a page: the words step aside and the camera flies in at the sign that leads there, and when it is there
    // the page can turn. Nothing pops up on the way.
    const depart = async (id: SignId) => {
      leaving.current = true;
      setTip(null); shutHello();
      document.documentElement.dataset.leaving = "";
      // Going to the work, a brick pops up in the middle as the camera closes in, and carries over to the work page, where
      // it lands beside the heading.
      if (id === "work" && stage.current) {
        // Named here rather than in the stylesheet, which would rename it, so it matches the brick on the work page.
        const brick = Object.assign(document.createElement("img"), { src: "/brick.webp", alt: "", className: styles.carry! });
        brick.style.viewTransitionName = "carry";
        setTimeout(() => stage.current?.append(brick), 220);
      }
      await post.current?.flyTo(id);
    };
    const go = async (id: SignId) => {
      // The mirror just rocks when poked, with a knock.
      if (id === "me") { play("tap"); return; }
      // Already on the way somewhere: a second pick would start a second flight, and the page would turn without its brick.
      if (leaving.current) return;
      const { href } = SIGNS[id];
      if (!href.startsWith("/")) { location.href = href; return; }
      // Clicked, the traffic light goes to the contact page like this too; pointing at it is what opens the card.
      await depart(id);
      router.push(href, { transitionTypes: turn("/", href) });
    };
    choose.current = go;
    // Left by the list of pages instead of by a sign, it goes the same way: the camera flies in at the sign for that page
    // (the mirror, for the page about him, which is where it pulls back from on the way home), and then the page turns.
    const noLeave = onLeave((to) => { const id = LEADS_TO[to]; if (id && !leaving.current) return depart(id); });
    const giveUp = window.setTimeout(letIn, GIVE_UP);
    const intro: Intro | null = "intro" in document.documentElement.dataset && stage.current && layer.current
      ? { stage: stage.current, layer: layer.current, look: { box: styles.step!, number: styles.number!, label: styles.part! }, onSettle: letIn, onDone: () => {} }
      : null;
    void import("@/lib/home/signpost").then(async ({ createSignpost }) => {
      if (gone || !canvas.current) return;
      const made = await createSignpost(canvas.current, {
        font: getComputedStyle(document.body).getPropertyValue("--font-label"), still: matchMedia("(prefers-reduced-motion: reduce)").matches, stage: stage.current, intro, arrive: arriving.current,
        onHover: (id, x, y) => {
          // A tick each time the pointer lands on a different sign. On the traffic light, the card for saying hi comes out;
          // off it, it goes a moment later, unless the pointer has moved up onto the card.
          const was = pointed.current;
          if (id && id !== was) play("select");
          pointed.current = id;
          if (leaving.current) return;
          setTip(id && id !== "me" ? { id, at: { x, y } } : null);
          // Off the light and onto another sign, the card for saying hi goes at once. Off it onto nothing, it is given the
          // blink it takes the pointer to reach the card, which starts right above the light.
          if (id === "hi") openHello(); else if (was === "hi" && !onCard.current) shutHello(id ? 0 : GRACE);
        },
        onPick: (id) => void go(id),
      });
      clearTimeout(giveUp);
      if (gone) made.dispose(); else { post.current = made; setWaiting(false); }
    }).catch(letIn);
    // Fetched again every quarter of an hour, so a tab left open doesn't show this morning's weather tonight.
    const weigh = () => void londonWeather().then((w) => { if (!gone && w) setWeather(w); });
    weigh();
    const again = window.setInterval(weigh, 15 * 60 * 1000);
    // The pages the signs go to, ready to go. Not the playground: fetching it ahead would bring its whole island along for everybody.
    router.prefetch("/work"); router.prefetch("/contact");
    return () => { gone = true; noLeave(); clearTimeout(giveUp); clearInterval(again); post.current?.dispose(); post.current = null; };
  }, [router]);
  const Icon = weather ? iconOf(weather) : Cloud;
  return (
    <div ref={stage} className={styles.stage} data-waiting={waiting || undefined}>
      <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
      <div ref={layer} className={styles.layer} aria-hidden="true" />
      <nav className={styles.ways} aria-label="Where to next">
        {(Object.keys(SIGNS) as (keyof typeof SIGNS)[]).map((id) => (
          // Landing on one from the keyboard does what the pointer does: the sign lights up and its card or label shows. Enter
          // does what a click does: the camera flies in, or the card for saying hi opens.
          <a
            key={id} href={SIGNS[id].href} ref={id === "hi" ? hiLink : undefined}
            // Only the keyboard lights a sign: focus put back here after the card is closed by a click lights nothing. On the
            // traffic light it brings out the card for saying hi, and Tab goes on into it.
            onFocus={(e) => { if (!post.current || !e.currentTarget.matches(":focus-visible")) return; post.current.point(id); play("select"); setTip({ id }); if (id === "hi") openHello(); }}
            onBlur={(e) => { post.current?.point(null); setTip(null); if (id === "hi" && !card.current?.contains(e.relatedTarget as Node)) shutHello(); }}
            // With a modifier held it is just a link, for a new tab or window.
            onClick={(e) => {
              if (!choose.current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              void choose.current(id);
            }}
          >{SIGNS[id].says}</a>
        ))}
      </nav>
      {/* The playground, as it looks, beside the arrow that goes there. */}
      <div className={`${styles.card} ${styles.peek}`} data-open={tip?.id === "play" || undefined} aria-hidden="true">
        <p className={styles.bar}><Gamepad2 size={13} strokeWidth={2} />johnmicheal.xyz/playground</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/playground.webp" alt="" width={800} height={500} />
      </div>
      {/* The time and the weather where he is, over the traffic light. */}
      {/* Saying hi: the email, to copy or write to, and the other places he is. */}
      <div
        ref={card} className={styles.hello} data-open={hello || undefined} role="dialog" aria-label="Say hi" aria-hidden={!hello} inert={!hello}
        // While the pointer or the keyboard is on it, it stays.
        onPointerEnter={() => { onCard.current = true; clearTimeout(shutting.current); }}
        onPointerLeave={() => { onCard.current = false; if (pointed.current !== "hi") shutHello(GRACE); }}
        onBlur={(e) => { if (!card.current?.contains(e.relatedTarget as Node) && e.relatedTarget !== hiLink.current) shutHello(); }}
      >
        {/* The time where he is, on the brick clock, and the weather there. */}
        <div className={styles.helloHead}>
          <Dial on={hello} />
          <div>
            <p className={styles.helloTitle}>Say hi</p>
            <p className={styles.helloNow}><Icon size={13} strokeWidth={2} aria-hidden="true" />{weather ? `${weather.temperature}°C in London, feels like ${weather.feels}°C` : "In London"}</p>
          </div>
        </div>
        <div className={styles.address}>
          <span>{EMAIL}</span>
          <button type="button" onClick={copy} className={styles.copy} data-copied={copied || undefined} data-sound="quiet">
            <span className={styles.copyIcon}><Copy size={13} strokeWidth={2} aria-hidden="true" data-hide={copied || undefined} /><Check size={13} strokeWidth={2.4} aria-hidden="true" data-hide={!copied || undefined} /></span>
            {/* Both words in one place, so the button keeps its width; one blurs out as the other comes in. */}
            <span className={styles.copyWord}>
              <span data-hide={copied || undefined} aria-hidden={copied || undefined}>Copy</span>
              <span data-hide={!copied || undefined} aria-hidden={!copied || undefined}>Copied</span>
            </span>
          </button>
        </div>
        <a className={styles.write} href={`mailto:${EMAIL}`}><Mail size={15} strokeWidth={2} aria-hidden="true" />Write an email<ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" /></a>
        <div className={styles.elsewhere}>
          {LINKS.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noreferrer">{l.label}<ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" /></a>)}
        </div>
      </div>
      {(tip?.id === "work" || tip?.id === "about") && (
        <span className={styles.tip} data-keys={tip.at ? undefined : ""} style={tip.at && { transform: `translate(${tip.at.x}px, ${tip.at.y}px)` }}>
          <span>{SIGNS[tip.id].says}</span>
        </span>
      )}
    </div>
  );
}
