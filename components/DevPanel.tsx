"use client";

import { useEffect, useRef } from "react";
import { type FolderApi, Pane } from "tweakpane";
import { isPage, LABELS } from "@/content/book";
import type { SceneHandle } from "@/lib/bricks/scene";
import styles from "./DevPanel.module.css";

/** Remembers whether it was hidden, the way the quality level is remembered. */
const HIDDEN = "dev hidden";
const ms = (v: number) => `${v.toFixed(1)} ms`;
const whole = (v: number) => Math.round(v).toLocaleString("en-GB");
type Stats = ReturnType<SceneHandle["dev"]["stats"]>;

/**
 * Everything a developer needs while the island runs: how fast it is and what it costs, the weather, the clock, the
 * camera, getting about, the match, the physics, and what is saved. Only on localhost. ` shows and hides it.
 */
export default function DevPanel({ scene }: { scene: SceneHandle }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { dev } = scene, { weather, tuning } = dev, el = box.current!;
    const pane = new Pane({ container: el, title: "Dev  (` hides this)" });
    // What the monitors read. Filled four times a second.
    const live = {
      fps: 0, frame: "", worst: "", cpu: "", gpu: "not timed", calls: "", triangles: "", shaders: "", geometries: "", textures: "", heap: "", dots: "",
      bodies: "", bricks: "", mode: "", near: "", at: "", camera: "", view: "", score: "", ball: "", card: "", sky: "",
    };
    const read = (s: Stats) => {
      Object.assign(live, {
        fps: Math.round(s.fps), frame: ms(s.frame), worst: ms(s.worst), cpu: ms(s.cpu), gpu: s.gpu === null ? live.gpu : ms(s.gpu),
        calls: whole(s.calls), triangles: whole(s.triangles), shaders: whole(s.shaders), geometries: whole(s.geometries), textures: whole(s.textures),
        heap: s.heap === null ? "n/a" : `${Math.round(s.heap / 1e6)} MB`, dots: `${(s.dots / 1e6).toFixed(2)} MP at ${s.ratio.toFixed(2)}x`,
        bodies: whole(s.bodies), bricks: `${whole(s.bricks)}, ${whole(s.astray)} loose`, mode: s.mode, near: s.near ?? "nothing",
        at: [s.at.x, s.at.y, s.at.z].map((v) => v.toFixed(1)).join(", "), camera: [s.camera.x, s.camera.y, s.camera.z].map((v) => v.toFixed(0)).join(", "),
        view: `yaw ${s.yaw.toFixed(2)}, pitch ${s.pitch.toFixed(2)}, ${s.reach.toFixed(0)} away`,
        sky: `${weather.tuning.kind} in ${weather.season}${weather.tuning.fixed ? ", held" : `, changes in ${Math.max(0, Math.round(weather.until))} s`}`,
        score: `Liverpool ${s.match.score.home}, Visitors ${s.match.score.away}`, ball: `${s.match.holder ?? "loose"}${s.match.playing ? ", you are playing" : ""}`, card: s.card,
      });
      quality.level = tuning.level ?? -1;
    };
    const quality = { level: -1 }, timing = { card: false };
    const watch = (folder: FolderApi, key: keyof typeof live, label: string) => folder.addBinding(live, key, { readonly: true, label, interval: 250, ...(key === "fps" && { format: (v: number) => v.toFixed(0) }) });

    const speed = pane.addFolder({ title: "Performance" });
    speed.addBinding(live, "fps", { readonly: true, view: "graph", label: "fps", min: 0, max: 150, interval: 250 });
    watch(speed, "fps", "fps now"); watch(speed, "frame", "frame"); watch(speed, "worst", "worst frame"); watch(speed, "cpu", "our code"); watch(speed, "gpu", "graphics card");
    speed.addBinding(timing, "card", { label: "time the card" }).on("change", ({ value }) => { if (value && !dev.timeCard(true)) live.gpu = "this card can't be timed"; if (!value) { dev.timeCard(false); live.gpu = "not timed"; } });
    speed.addBinding(quality, "level", { label: "quality", options: { "auto": -1, "0, lowest": 0, "1": 1, "2": 2, "3, best": 3 } }).on("change", ({ value }) => dev.level(value < 0 ? null : value));
    watch(speed, "dots", "picture"); watch(speed, "calls", "draw calls"); watch(speed, "triangles", "triangles"); watch(speed, "shaders", "shaders");
    watch(speed, "geometries", "shapes"); watch(speed, "textures", "textures"); watch(speed, "heap", "memory"); watch(speed, "card", "card");

    const sky = pane.addFolder({ title: "Weather", expanded: false }), { tuning: air } = weather, refresh = () => pane.refresh();
    sky.addBinding(live, "sky", { readonly: true, label: "now", interval: 250 });
    // Choosing one keeps it. Letting go hands it back to the season.
    sky.addBinding(air, "kind", { label: "weather", options: { clear: "clear", snow: "snow", rain: "rain", storm: "storm", fog: "fog" } }).on("change", () => { air.fixed = true; refresh(); });
    sky.addBinding(air, "fixed", { label: "stays like this" });
    sky.addButton({ title: "Change it now" }).on("click", () => { air.fixed = false; weather.until = 0; });
    sky.addBinding(air, "amount", { label: "how much falls", min: 0, max: 1.6, step: 0.05 });
    sky.addBinding(air, "wind", { label: "wind, times", min: -3, max: 4, step: 0.05 });
    sky.addBinding(air, "speed", { label: "fall speed", min: 0, max: 3, step: 0.05 });
    sky.addBinding(weather.depth, "value", { label: "snow lying", min: 0, max: 1, step: 0.01 });
    sky.addBinding(air, "settling", { label: "snow settles" });
    sky.addBinding(weather.wet, "value", { label: "wet ground", min: 0, max: 1, step: 0.01 });

    const clock = pane.addFolder({ title: "Time", expanded: false });
    clock.addBinding(tuning, "paused", { label: "paused" });
    clock.addBinding(tuning, "speed", { label: "speed", min: 0, max: 3, step: 0.05 });
    clock.addButton({ title: "Slow motion" }).on("click", () => { tuning.speed = 0.25; pane.refresh(); });
    clock.addButton({ title: "Normal" }).on("click", () => { tuning.speed = 1; tuning.paused = false; pane.refresh(); });

    const eye = pane.addFolder({ title: "Camera", expanded: false });
    eye.addBinding(tuning, "homing", { label: "swings to front" });
    watch(eye, "mode", "mode"); watch(eye, "view", "view"); watch(eye, "camera", "camera at");

    const about = pane.addFolder({ title: "Go to", expanded: false }), where = { to: "start" };
    about.addBinding(where, "to", { label: "place", options: Object.fromEntries(Object.keys(dev.spots).map((id) => [isPage(id) ? LABELS[id] : id[0]!.toUpperCase() + id.slice(1), id])) });
    about.addButton({ title: "Go there" }).on("click", () => dev.go(dev.spots[where.to]!));
    watch(about, "at", "you are at"); watch(about, "near", "next to");

    const ball = pane.addFolder({ title: "Match", expanded: false });
    watch(ball, "score", "score"); watch(ball, "ball", "ball with");
    ball.addButton({ title: "Ball at my feet" }).on("click", () => dev.ball());
    ball.addButton({ title: "New match, our kick-off" }).on("click", () => dev.kickOff());

    const bricks = pane.addFolder({ title: "World", expanded: false }), looks = { outlines: false };
    bricks.addBinding(looks, "outlines", { label: "physics outlines" }).on("change", ({ value }) => dev.outlines(value));
    watch(bricks, "bricks", "bricks"); watch(bricks, "bodies", "bodies");
    bricks.addButton({ title: "Knock it all down" }).on("click", () => scene.shake());
    bricks.addButton({ title: "Put it back" }).on("click", () => scene.rebuild());
    bricks.addButton({ title: "Find every gold brick" }).on("click", () => dev.gold(true));
    bricks.addButton({ title: "Hide the gold again" }).on("click", () => dev.gold(false));
    bricks.addButton({ title: "Super Johnmicheal" }).on("click", () => dev.grow());

    const kept = pane.addFolder({ title: "Saved", expanded: false });
    kept.addButton({ title: "Copy the state, for a bug report" }).on("click", () => {
      const s = dev.stats();
      void navigator.clipboard.writeText(JSON.stringify({ ...s, at: s.at.toArray(), camera: s.camera.toArray(), tuning, address: location.href, screen: [innerWidth, innerHeight, devicePixelRatio], agent: navigator.userAgent }, null, 2));
    });
    kept.addButton({ title: "Forget everything and reload" }).on("click", () => { for (const key of ["gold", "lap", "level"]) localStorage.removeItem(key); sessionStorage.clear(); location.reload(); });

    const tick = setInterval(() => read(dev.stats()), 250);
    // ` shows and hides it, wherever the focus is, as long as nobody is typing.
    const hide = (hidden: boolean) => { el.hidden = hidden; try { localStorage.setItem(HIDDEN, hidden ? "1" : ""); } catch { /* A private window. */ } };
    const key = (e: KeyboardEvent) => { if (e.code === "Backquote" && !(e.target instanceof HTMLInputElement)) hide(!el.hidden); };
    hide(localStorage.getItem(HIDDEN) === "1");
    addEventListener("keydown", key);
    return () => { clearInterval(tick); removeEventListener("keydown", key); dev.outlines(false); dev.timeCard(false); pane.dispose(); };
  }, [scene]);
  return <div ref={box} className={styles.panel} data-dev="" />;
}
