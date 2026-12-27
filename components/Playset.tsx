"use client";

import { AnimatePresence } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { isPage, LABELS, PAGES, type PartsLists } from "@/content/book";
import { local, panelHas } from "@/lib/dev";
import type { Dash } from "@/lib/bricks/race";
import type { Insets } from "@/lib/bricks/rig";
import type { News, Over, SceneHandle, Thing } from "@/lib/bricks/scene";
import type { SetId } from "@/lib/bricks/town";
import { arriving, Missing, startAgain } from "./arriving";
import { Booklet, type Page } from "./Booklet";
import { BrickButton, BrickMotion, Cap, Prompt, SpeakerIcon, Swapped, Tile } from "./Brick";
import { Dashboard, type Lap } from "./Dashboard";
import { Facts } from "./Facts";
import { MapIsland } from "./MapIsland";
import { DrivingLesson, Lesson } from "./Keys";
import styles from "./Playset.module.css";
import { Power, type ShowPower } from "./Power";

/** Fetched only on the developer's own machine. */
const DevPanel = lazy(() => import("./DevPanel"));

/** The table comes out of the tone mapping as exactly the blue of the page, so nothing jumps when the island appears. */
const LOOK = { sea: "#1b6fbe", table: "#397cc8", page: "#1a73c4" };
/** How often it builds the island again after the graphics card has let go of it, before it gives up. */
const REBUILDS = 3;
const QUIET: News = { mode: "map", astray: 0, holding: false, building: true, near: null, found: [], playing: false, mate: null, arrived: false, walked: false, sitting: false };
const SAVED = "gold", BEST = "lap";
/** What E does with the things that have nothing to read. */
const VERBS: Record<Thing, string> = { car: "Race", seat: "Sit down", boat: "Sail", lever: "Send the train", bell: "Ring Big Ben", ball: "Kick it", pass: "Pass", call: "Call for the ball", tackle: "Tackle" };

const recall = (): SetId[] => { try { return (JSON.parse(localStorage.getItem(SAVED) ?? "[]") as string[]).filter(isPage); } catch { return []; } };
/** Takes the place out of the address, if it names one. The address is only a way in, so it doesn't stay there. */
function takeHash(): Page | null {
  // A mangled address (a stray % from a broken link) names nowhere, rather than stopping the island loading.
  let id: string;
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { return null; }
  if (id !== "contents" && !isPage(id)) return null;
  history.replaceState(null, "", location.pathname + location.search);
  return id;
}
/** The place a link asked for. Loading the page again always starts at the beginning. */
const ASKED = typeof window === "undefined" ? null : ((asked) => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload" ? null : asked)(takeHash());

export function Playset({ parts }: { parts: PartsLists }) {
  const canvas = useRef<HTMLCanvasElement>(null), booklet = useRef<HTMLElement>(null), scene = useRef<SceneHandle | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [over, setOver] = useState<Over | null>(null);
  // Not known until the page is in a browser, so it starts off.
  const [dev, setDev] = useState(false);
  useEffect(() => setDev(local()), []);
  const [page, setPage] = useState<Page | null>(null);
  const [news, setNews] = useState(QUIET);
  const [apart, setApart] = useState(0);
  const [sound, setSound] = useState(true);
  const showDash = useRef<((dash: Dash | null) => void) | null>(null), lapGone = useRef(0);
  const [lap, setLap] = useState<Lap | null>(null);
  const showPower = useRef<ShowPower | null>(null), says = useRef<HTMLDivElement>(null), [shout, setShout] = useState<{ text: string; glad: boolean } | null>(null), shoutGone = useRef(0);
  // On a slow line or without 3D the booklet is there to read in the meantime. Otherwise nothing stands in front of the opening.
  const [slow, setSlow] = useState(false), [offline, setOffline] = useState(false), [built, setBuilt] = useState(0);
  useEffect(() => {
    if (state === "ready") return setSlow(false);
    const wait = setTimeout(() => setSlow(true), state === "failed" ? 0 : 4000), look = () => setOffline(!navigator.onLine);
    look(); addEventListener("online", look); addEventListener("offline", look);
    return () => { clearTimeout(wait); removeEventListener("online", look); removeEventListener("offline", look); };
  }, [state]);

  const [missing, setMissing] = useState(false), reading = useRef(false);
  useEffect(() => { reading.current = page !== null; }, [page]);
  const turnTo = useCallback((next: Page | null) => { setPage(next); setApart(0); }, []);

  /** What the booklet and the buttons leave free. */
  const room = useCallback((open: boolean): Insets => {
    const book = booklet.current;
    return open && book ? { left: book.offsetLeft + book.offsetWidth + 40, right: 50, top: 70, bottom: 110 } : { left: 34, right: 34, top: 26, bottom: 92 };
  }, []);

  useEffect(() => {
    let gone = false;
    const table = canvas.current!, hash = () => { const to = takeHash(); if (to) turnTo(to); };
    addEventListener("hashchange", hash);
    // A graphics card that runs out of memory throws everything away. The island is built again, on a new canvas and with less of it.
    const dropped = () => { if (gone) return; if (built >= REBUILDS) { setState("failed"); return; } scene.current?.settle(); setNews(QUIET); setState("loading"); setBuilt(built + 1); };
    table.addEventListener("webglcontextlost", dropped);
    void (async () => {
      try {
        const [{ createScene }, { unpack }, town] = await arriving();
        if (gone) return;
        const css = getComputedStyle(document.body);
        const made = await createScene({
          canvas: table, town: unpack(town), brief: built > 0, dev: local(), look: LOOK, insets: room(false), found: recall(), at: ASKED === "contents" ? null : ASKED,
          still: matchMedia("(prefers-reduced-motion: reduce)").matches, fonts: { label: css.getPropertyValue("--font-label"), text: css.getPropertyValue("--font-text") },
          onRead: turnTo, onNews: setNews, onDash: (d) => showDash.current?.(d), best: Number(localStorage.getItem(BEST)) || null,
          onShout(text, glad) { setShout({ text, glad }); clearTimeout(shoutGone.current); shoutGone.current = window.setTimeout(() => setShout(null), 1500 + text.length * 40); },
          onPower: (power, x, y) => showPower.current?.(power, x, y),
          onHover: setOver,
          onSeat(x, y) { if (says.current) says.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; },
          onLap(time, record, finished) {
            if (record) localStorage.setItem(BEST, String(time));
            setLap({ time, record, finished });
            clearTimeout(lapGone.current);
            lapGone.current = window.setTimeout(() => setLap(null), finished ? 5200 : 2600);
          },
        });
        if (gone) return made.dispose();
        scene.current = made;
        made.begin();
        if (process.env.NODE_ENV !== "production") Object.assign(window, { scene: made });
        setState("ready");
      } catch (error) {
        if (gone) return;
        // Nobody loses the page they are reading. They get a button instead.
        const missing = error instanceof Missing;
        if (missing && !reading.current && startAgain()) return;
        console.error(error);
        setMissing(missing); setState("failed"); setPage((p) => p ?? ASKED ?? "contents");
      }
    })();
    return () => { gone = true; removeEventListener("hashchange", hash); table.removeEventListener("webglcontextlost", dropped); scene.current?.dispose(); scene.current = null; };
  }, [room, turnTo, built]);

  const { mode, near, building, found, holding, astray, arrived, walked, sitting, playing, mate } = news;
  // The router puts the address back the way it found it, so it is cleared once more.
  useEffect(() => { if (!arrived) return; takeHash(); if (ASKED === "contents") setPage("contents"); }, [arrived]);
  useEffect(() => { if (arrived) scene.current?.read(page && page !== "contents" ? page : null, room(true)); }, [page, arrived, room]);
  useEffect(() => { scene.current?.sound(sound); }, [sound, state]);
  useEffect(() => { if (found.length) localStorage.setItem(SAVED, JSON.stringify(found)); }, [found]);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === "Escape") { if (page) turnTo(null); else if (mode === "map") scene.current?.map(false); }
      if (e.target instanceof HTMLInputElement || panelHas(e.target)) return;
      if (e.code === "KeyE") { if (page) turnTo(null); else if (near && isPage(near)) turnTo(near); else scene.current?.use(); }
      if (e.code === "KeyM") { if (page) turnTo(null); scene.current?.map(mode !== "map"); }
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [page, near, mode, turnTo]);

  const ready = state === "ready" && arrived, walking = ready && !page && mode === "walk", driving = ready && !page && mode === "drive", sailing = ready && !page && mode === "sail";
  return (
    <div className={styles.room} data-state={state}>
      <canvas key={built} ref={canvas} className={styles.table} aria-label="An island built out of bricks that you can walk around. The booklet has the same content as text." role="img" />
      {/* A real brick from the box, photographed in the same light, hopping until the rest arrive. */}
      {state === "loading" && <div className={styles.wait} aria-hidden="true" />}
      {state === "loading" && (slow || offline) && <p className={styles.note} role="status">{offline ? "You’re offline. It carries on when you’re back." : "Still unpacking the bricks. The booklet is ready to read."}</p>}
      {state === "failed" && <div className={styles.name} aria-hidden="true" />}
      <BrickMotion>
        <AnimatePresence>
          {ready && !page && <div className={styles.count} key="count"><Tile><span><i aria-hidden="true" />{found.length} of {PAGES.length}</span></Tile></div>}
        </AnimatePresence>
        <div className={styles.help} role="status">
          {walking && <Lesson walked={walked} holding={holding} busy={playing} />}
          <AnimatePresence mode="popLayout">
            {walking && near && !holding && !isPage(near) && <Prompt key={sitting ? "stand" : near} letter="E" label={sitting ? "Get up" : mate ? `Pass to ${mate}` : VERBS[near]} onClick={() => scene.current?.use()} />}
            {walking && near === "pass" && <Prompt key="shoot" letter="F" label="Hold to shoot" onHold={(down) => scene.current?.kick(down)} />}
            {walking && walked && near && !holding && isPage(near) && <Prompt key={near} letter="E" label={LABELS[near]} onClick={() => turnTo(near)} />}
            {ready && !page && mode === "map" && <Tile key="map">Click anywhere to drop in</Tile>}
          </AnimatePresence>
        </div>
        <div className={styles.driving} hidden={!driving}>
          <Dashboard show={showDash} lap={lap} onAgain={() => scene.current?.again()} />
          {driving && <div className={styles.lesson}><DrivingLesson /></div>}
        </div>
        {walking && sitting && <Facts anchor={says} />}
        <Power show={showPower} />
        <AnimatePresence>{ready && !page && mode === "map" && <MapIsland key="island" over={over} found={found} />}</AnimatePresence>
        {dev && state === "ready" && scene.current && <Suspense fallback={null}><DevPanel key={built} scene={scene.current} /></Suspense>}
        <div className={styles.shout} role="status"><AnimatePresence mode="popLayout">{walking && shout && <Swapped key={shout.text}><Cap color={shout.glad ? "yellow" : "white"}>{shout.text}</Cap></Swapped>}</AnimatePresence></div>
        {sailing && <div className={styles.driving}><div className={styles.lesson}><DrivingLesson boat /></div></div>}
        <div className={styles.controls}>
          {/* Back to the words. A whole new page, so all of this is let go of. */}
          {!page && <div className={styles.tools}><BrickButton color="white" studs={2} label="Home" onClick={() => location.assign("/")} /></div>}
          {!page && (ready || slow) && (
            // A new gold brick makes it jump, because there is something new to read in it.
            <div className={styles.tools} key={found.length} data-new={found.length && ready ? "" : undefined}>
              <BrickButton color="yellow" studs={3} label="Booklet" onClick={() => turnTo("contents")} />
              {ready && <BrickButton color="azure" studs={2} label={mode === "map" ? "Walk" : "Map"} busy={building} onClick={() => scene.current?.map(mode !== "map")} />}
            </div>
          )}
          {state === "failed" && missing && <div className={styles.tools} data-right=""><BrickButton color="green" studs={3} label="Try again" onClick={() => location.reload()} /></div>}
          {ready && (
            <div className={styles.tools} data-right="">
              {astray > 0
                ? <BrickButton key="plate" color="green" studs={3} label="Put it back" busy={building} onClick={() => scene.current?.rebuild()} />
                : <BrickButton key="plate" color="red" studs={3} label="Knock down" busy={building} onClick={() => scene.current?.shake()} />}
              <BrickButton color="white" studs={2} label="Sound" pressed={sound} onClick={() => setSound(!sound)}><SpeakerIcon on={sound} /></BrickButton>
            </div>
          )}
        </div>
        <Booklet ref={booklet} page={page} parts={parts} found={found} apart={apart} model={state === "ready"} onTurn={turnTo} onApart={(v) => { setApart(v); scene.current?.apart(v); }} />
      </BrickMotion>
    </div>
  );
}
