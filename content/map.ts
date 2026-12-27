import type { Over, Sight } from "@/lib/bricks/scene";
import type { SetId } from "@/lib/bricks/town";
import { TITLES } from "./book";
import { FEATURED, MORE } from "./site";

/** One line about each place, for the island at the top of the map. Projects say what they do. */
const LINES = {
  about: "That’s me, in bricks. The booklet has the rest.",
  career: "Every job so far, as a staircase. Climb to the top.",
  mailbox: "Write to me. The post box is bigger than you.",
  ...Object.fromEntries([...FEATURED, ...MORE].map((p) => [p.slug, p.what])),
} as Record<SetId, string>;

/** What else there is to point at. */
const SIGHTS: Record<Sight, { name: string; line: string }> = {
  london: { name: "London", line: "Big Ben, the Eye and Tower Bridge. You can ring the bell." },
  anfield: { name: "Anfield", line: "There’s a match on. Walk onto the pitch to play." },
  track: { name: "The race track", line: "Get in the car on the grid and race three laps." },
  pier: { name: "The pier", line: "Boats to London and Liverpool. Hop in and sail." },
};

/** What the island says about whatever the pointer is on. */
export const describe = (over: Over): { name: string; line: string } => over.kind === "place" ? { name: TITLES[over.id], line: LINES[over.id] } : SIGHTS[over.id];
