export const LUA = "https://heylua.ai";
export const GREYNOTE = "https://greynote.app";

/** `caption` is the one line that goes with its name in a list, in his words from the old site. `what` is the longer line in the booklet. */
type Project = { name: string; slug: string; href: string; what: string; caption: string };

/** The four to see first. One picture each, in public/work. */
export const FEATURED: readonly Project[] = [
  { name: "Drawly", slug: "drawly", href: "https://drawly-olive.vercel.app", what: "A live AI host describes a secret thing. You draw it on paper and it judges you on camera.", caption: "AI drawing game that judges you on camera" },
  { name: "Mazebox", slug: "mazebox", href: "https://mazebox.vercel.app", what: "Hack-a-duck 2025 winner. An AI guide to campus, with 3D maps and directions inside buildings.", caption: "Hackathon Project for Hack-a-duck 2025" },
  { name: "BrandScope", slug: "brandscope", href: "https://usebrandscope.vercel.app", what: "Asks 15+ AI models about a brand, then shows where it ranks and which sources they cite.", caption: "Prompt monitoring for businesses using Answer Engines" },
  { name: "Greynote Platform", slug: "greynote", href: GREYNOTE, what: "Seven apps that run a school, from results to invoices. Used by 100+ schools and parents.", caption: "Web platform for K-12 academic content management" },
];

/** The rest. One picture each too, named slug-1. */
export const MORE: readonly Project[] = [
  { name: "NTU AI Robotics Society", slug: "airobosoc", href: "https://www.airobosoc-ntu.com", what: "The society’s home online, with its projects, its events and RAMboo, a mascot you can talk to.", caption: "Website for the AI Robotics Society at NTU" },
  { name: "Braze AI", slug: "braze", href: "https://youtu.be/CWsiq4a7Ilw", what: "Fixes merge conflicts from plain English, shows you the result, then commits clean code.", caption: "Coding Agent to automatically fix merge conflicts" },
  { name: "Flowdeck", slug: "flowdeck", href: "https://youtu.be/1ig6yIGrrb8", what: "AI agents that take the booking: one reads the request, one checks slots, one finds the match.", caption: "AI Agent for appointment based businesses" },
  { name: "Greynote Studio", slug: "studio", href: "https://www.youtube.com/@GreynoteLimited/videos", what: "Where tutors publish their content, sell it on a marketplace and track every view and payment.", caption: "Comprehensive platform for Tutors on Greynote" },
  { name: "Whop Wins by Siya", slug: "whop", href: "https://whop.com/apps/app_GZakxXgrbGBb8s/", what: "Redesign of the wall where Whop communities post and celebrate their wins. Over 16k users.", caption: "Redesign of Whop Wins. Over 16k users" },
  { name: "Ojà mi", slug: "ojami", href: "https://github.com/johnmiicheal/ojami", what: "Online stores for small African businesses, with Kora payments and a way to pay offline.", caption: "Digital marketplace powered by Kora Payments" },
  { name: "Nest App", slug: "nest", href: "https://github.com/johnmiicheal/nest", what: "Find a roommate, browse apartments and chat with the people you live with, all in one app.", caption: "Find roommates and apartments, create new memories" },
  { name: "Tabetai", slug: "tabetai", href: "https://trytabetai.vercel.app", what: "An AI agent that finds recipes, plans your meals and pulls up the cooking videos to go with them.", caption: "AI Agent for Cooking Recipes and Food Planner" },
  { name: "Quasar Payment System", slug: "quasar", href: "https://github.com/quasarpay", what: "Voice banking with a model that sets your loan limit. Second runner-up, 3Line Hackathon.", caption: "Implementing action models with AI for Fintech" },
];

export const HISTORY = [
  {
    title: "Work",
    rows: [
      // `logo` is a picture in public/logos; without one, `sign` says which drawn mark stands in for it.
      { name: "Lua AI (YC F25)", what: "Senior platform engineer", when: "2025-now", logo: "lua", dark: true },
      { name: "Stealth AI Startup", what: "AI engineer", when: "2025", sign: "hidden" },
      { name: "Greynote", what: "Founding engineer", when: "2022-2025", logo: "greynote", full: true },
      { name: "3Line", what: "Product design engineer", when: "2022-2023", logo: "3line", full: true },
    ],
  },
  {
    title: "Education",
    rows: [
      { name: "Nottingham Trent University", what: "MSc Software Engineering, Distinction", when: "2026", logo: "ntu" },
      { name: "Covenant University", what: "BEng Information and Communication", when: "2023", logo: "covenant" },
    ],
  },
] as const;

const ended = (when: string) => when.endsWith("now") ? 9999 : Number(when.slice(-4));
/** Everything above in one line, oldest first. The staircase and the booklet both follow it. */
export const CAREER = HISTORY.flatMap((part) => [...part.rows]).sort((a, b) => ended(a.when) - ended(b.when));

/** What he tells you when he sits down. One at a time, so keep them short. */
export const FACTS: readonly string[] = [
  "I’m 6ft4. A bit shorter in bricks.",
  "Liverpool fan. You’ll never walk alone.",
  "Messi stan. No debates, please.",
  "DC over Marvel. Every time.",
  "Playing GTA VI, which explains the driving.",
];

export const EMAIL = "michealelijah301@gmail.com";
export const LINKS = [
  { label: "X", href: "https://x.com/johnmiiiicheal" },
  { label: "GitHub", href: "https://github.com/johnmiicheal" },
  { label: "LinkedIn", href: "https://linkedin.com/in/johnmiicheal" },
] as const;
