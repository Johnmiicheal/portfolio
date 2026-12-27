import { type Moment, outside } from "@/lib/bricks/football";

/** What the commentator says. {me} is whoever did it, {who} is the other one in it. Short enough to read without taking your eyes off the ball. */
const LINES = {
  kickOff: ["And we’re off at Anfield!", "Johnmicheal’s on! Attacking the Kop", "Here we go. Liverpool, towards the Kop"],
  // Yours.
  rocket: ["What a screamer from {me}!", "That is an absolute rocket!", "Thunderbolt! The keeper never saw it", "He’s only gone and hit a worldie!", "An absolute howitzer from {me}!"],
  topBins: ["Top bins! From out there!", "Right in the postage stamp!", "Get in! Top corner from range!"],
  miles: ["From another postcode! Unbelievable!", "He’s scored from his own half, near enough!", "You cannot save those. Ridiculous!"],
  low: ["Drilled into the bottom corner!", "Low, hard, and in at the far post", "Skidded in from outside the box!"],
  inside: ["{me} slots it home!", "Clinical. Absolutely clinical", "Cool as you like from {me}", "Buried it! No mistake from there", "Tucked away with a smile"],
  roof: ["Smashed into the roof of the net!", "Nearly took the net off!", "High and handsome from {me}!"],
  tapIn: ["A tap-in, but they all count", "Proper poacher’s goal, that", "He couldn’t miss, and he didn’t"],
  setUp: ["{who} on a plate for {me}. Goal!", "Lovely ball from {who}, lovelier finish!", "{who} slips him in, {me} does the rest!"],
  hatTrick: ["Hat-trick! Give the man the match ball!", "Three! Take a bow, {me}!"],
  ownYours: ["Wrong end, {me}! Oh dear, oh dear", "Own goal! We don’t talk about that one"],
  // The others'.
  mate: ["{me} finds the net!", "Goal! {me} was never missing that", "{me}! The Kop goes wild!", "Take that, {me} with the finish!"],
  assist: ["{me} scores! What a ball from {who}!", "On a plate for {me}. Assist: {who}", "{who} unlocks them, {me} finishes!"],
  against: ["The visitors score. Anfield goes quiet", "Punished! That’s poor defending", "A sucker punch from the visitors"],
  ownGoal: ["Own goal! He won’t want to see that again", "Into his own net! Comedy of errors"],
  // Not quite.
  saved: ["Big save! Strong hand from the keeper", "Tipped away! {me} can’t believe it", "Fingertips! How has he kept that out?", "Good height for a keeper, that"],
  held: ["Straight down the keeper’s throat", "Comfortable. He needed more on that", "No power, no problem for the keeper"],
  alisson: ["What a save from Alisson!", "Alisson stands tall again!", "Alisson says no. Not today", "Safe as houses, that Alisson"],
  over: ["Row Z! He leaned back on that one", "Skied it! Somebody in the Kop has that", "Over the bar. Too much on it", "That one’s still rising"],
  wide: ["Just wide of the post!", "Dragged it wide. He’ll be fuming", "Whistles past the upright!"],
  post: ["Off the woodwork!", "Rattles the frame! So unlucky", "The post is still shaking!"],
  // The dirty work.
  tackle: ["Crunching tackle from {me}!", "Got all of the ball. Superb", "Clean as a whistle. Lovely tackle", "He’s had his pocket picked by {me}!", "Reducer! And he’s won it fairly"],
  mateTackle: ["{me} wins it back!", "Great challenge from {me}"],
  missed: ["Sold him a dummy there", "Went to ground too early", "He’s bought that one, hook and line"],
  robbed: ["Dispossessed! Nobody shouted “man on”", "Too long on the ball. He’s been robbed", "Clattered! The ref waves play on"],
  cutOut: ["Read it like a book. {me} nicks it", "{me} snuffs it out"],
  gaveAway: ["Given away cheaply, that", "Telegraphed pass. Cut out"],
} as const satisfies Record<string, readonly string[]>;
type Mood = keyof typeof LINES;

/** Which kind of moment it is, and how much it matters. The big ones are never talked over. */
function mood(m: Moment): { mood: Mood; big: boolean } | null {
  switch (m.what) {
    case "goal": {
      const big = true;
      if (m.own) return { mood: m.by.you ? "ownYours" : m.by.side === "home" ? "against" : "ownGoal", big };
      if (m.by.side === "away") return { mood: "against", big };
      if (!m.by.you) return { mood: m.setUp?.you ? "assist" : "mate", big };
      if (m.yours % 3 === 0) return { mood: "hatTrick", big };
      if (outside(m.from)) return { mood: m.from > 28 ? "miles" : m.high ? (m.power > 0.72 ? "rocket" : "topBins") : m.power > 0.55 ? "rocket" : "low", big };
      if (m.from < 5.5) return { mood: "tapIn", big };
      if (m.setUp?.name) return { mood: "setUp", big };
      return { mood: m.high ? "roof" : "inside", big };
    }
    case "saved": case "held": return { mood: m.keeper ? "alisson" : m.what, big: true };
    case "over": case "wide": case "post": return m.by.name ? { mood: m.what, big: m.what === "post" } : null;
    case "tackle": return m.by.you ? { mood: "tackle", big: false } : m.by.name ? { mood: "mateTackle", big: false } : null;
    case "robbed": return { mood: "robbed", big: false };
    case "missed": return { mood: "missed", big: false };
    case "cut out": return { mood: m.by.you ? "cutOut" : "gaveAway", big: false };
    case "kick-off": return { mood: "kickOff", big: true };
    case "score": return null;
  }
}

const said = new Map<Mood, number>();
/** What to say about it, or nothing. He never says the same thing twice in a row. */
export function commentary(m: Moment, roll = Math.random): { text: string; big: boolean } | null {
  if (m.what === "score") return { text: `Liverpool ${m.home}, Visitors ${m.away}`, big: false };
  const found = mood(m);
  if (!found) return null;
  const lines: readonly string[] = LINES[found.mood], before = said.get(found.mood), n = before === undefined ? Math.floor(roll() * lines.length) : (before + 1 + Math.floor(roll() * (lines.length - 1))) % lines.length;
  said.set(found.mood, n);
  const who = m.what === "goal" ? m.setUp?.name : m.what === "tackle" || m.what === "robbed" || m.what === "cut out" ? m.on.name : null;
  return { text: lines[n]!.replaceAll("{me}", ("by" in m && m.by.name) || "The visitors").replaceAll("{who}", who ?? "him"), big: found.big };
}
export const EVERY_LINE: readonly string[] = Object.values(LINES).flat();
