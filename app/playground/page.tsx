import { readdirSync } from "node:fs";
import type { Metadata, Viewport } from "next";
import { Turn } from "@/components/Turn";
import { Playset } from "@/components/Playset";
import { partsList, type PartsLists } from "@/content/book";
import { MODELS } from "@/lib/bricks/models";

export const metadata: Metadata = {
  title: "The playground, Johnmicheal",
  description: "Everything Johnmicheal has made, as an island built out of bricks. Walk around it, race round it, or knock it down.",
  alternates: { canonical: "/playground" },
};
/** The sea, round the edges of the screen too. */
export const viewport: Viewport = { themeColor: "#1a73c4", viewportFit: "cover" };

const PARTS = Object.fromEntries(Object.entries(MODELS).map(([id, make]) => [id, partsList(make())])) as unknown as PartsLists;

/** The physics, by the name the build gave it. The page is made after that, so it can ask for it straight away instead of finding out about it last. */
function physics(): string[] { try { return readdirSync(/* turbopackIgnore: true */ ".next/static/chunks").filter((f) => f.endsWith(".wasm")).map((f) => `/_next/static/chunks/${f}`); } catch { return []; } }

/** The island: the playground you can walk round, as big as the screen. */
export default function Playground() {
  return (
    <Turn>
    <main>
      {/* The hopping brick first, so there is something to look at. It is tiny. */}
      <link rel="preload" href="/brick.webp" as="image" fetchPriority="high" />
      <link rel="preload" href="/town" as="fetch" crossOrigin="anonymous" />
      {process.env.NODE_ENV === "production" && physics().map((href) => <link key={href} rel="preload" href={href} as="fetch" crossOrigin="anonymous" fetchPriority="low" />)}
      <h1 className="unseen">Johnmicheal’s playground</h1>
      <Playset parts={PARTS} />
    </main>
    </Turn>
  );
}
