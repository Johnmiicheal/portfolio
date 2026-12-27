import { CAREER as JOBS } from "@/content/site";
import { planter } from "../kit";
import type { Color } from "../parts";
import { Sculpture } from "../sculpt";

const LOOKS: Record<string, { color: Color; ink: Color }> = {
  "Lua AI (YC F25)": { color: "black", ink: "white" },
  "Nottingham Trent University": { color: "magenta", ink: "white" },
  "Stealth AI Startup": { color: "slate", ink: "white" },
  Greynote: { color: "amber", ink: "black" },
  "Covenant University": { color: "purple", ink: "white" },
  "3Line": { color: "red", ink: "white" },
};
const HIGH = 6, DEEP = 3;

/** The career as a staircase. What came first is the first step, and every step stands on the ones before it. */
export function career() {
  const s = new Sculpture();
  JOBS.forEach((job, i) => {
    const { color, ink } = LOOKS[job.name]!, y = i * HIGH, z = 15 - i * DEEP, last = i === JOBS.length - 1;
    s.put("brick", color, [2, y, z], [18, DEEP, HIGH], { print: { face: "front", art: "text", text: job.name, sub: `${job.what}, ${job.when}`, ink } });
    // Whatever stands behind this step carries the next one.
    if (!last) for (let x = 2; x < 20; x += 6) s.put("brick", color, [x, y, 0], [6, z, HIGH]);
    // Stairs up the side, two to a job, low enough to walk.
    s.put("brick", "mist", [20, y, z + 1], [4, 2, 3]).put("brick", "silver", [20, y, 0], [4, z + 1, HIGH]);
  });
  const top = JOBS.length * HIGH;
  s.put("tile", "gold", [9, top, 0], [4, 2, 1], { print: { face: "top", art: "star", ink: "red" } });
  s.put("bar", "white", [2, top, 0], [1, 1, 12]).put("bar", "white", [2, top + 12, 0], [1, 1, 6]).put("dome", "gold", [2, top + 18, 0], [1, 1, 1]);
  s.put("flag", "azure", [3, top + 9, 0], [6, 1, 8], { clip: true });
  return s.bring(planter(2, ["yellow", "white"]), 0, 0, 17).bring(planter(2, ["pink", "yellow"]), 24, 0, 17).parts;
}
