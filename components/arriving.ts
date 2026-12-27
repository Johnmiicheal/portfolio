import type { PackedTown } from "@/lib/bricks/pack";

const TRIES = 9, AGAIN = "again", RESTARTS = 4;
const sleep = (long: number) => new Promise<void>((go) => setTimeout(go, long));
const online = () => new Promise<void>((go) => { if (navigator.onLine) go(); else addEventListener("online", () => go(), { once: true }); });

/** Something didn't make it over the line. Nothing is wrong with the machine, so it is worth trying again. */
export class Missing extends Error {}

/** Keeps asking until it gets an answer. Without a connection it waits for one, however long that takes. */
async function persist<T>(ask: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await ask(); } catch (cause) {
      if (i >= TRIES) throw new Missing("Gave up", { cause });
      await online();
      await sleep(Math.min(8000, 300 * 2 ** i));
    }
  }
}
const town = async () => { const r = await fetch("/town"); if (!r.ok) throw new Error(`The town didn't arrive: ${r.status}`); return await r.json() as PackedTown; };
const piece = <T>(code: Promise<T>): Promise<T> => code.catch((cause: unknown) => { throw new Missing("A piece of the page didn't arrive", { cause }); });

/** The bricks, the physics and the plan of the island. The check keeps them out of the server's bundle. */
const fetching = typeof window === "undefined" ? null : () => Promise.all([piece(import("@/lib/bricks/scene")), piece(import("@/lib/bricks/pack")), persist(town)]);
// They are big, so they are on their way before the page has even woken up. Whoever asks for them hears about it going wrong.
let first = fetching?.();
first?.catch(() => {});

export async function arriving() {
  const all = await (first ??= fetching!());
  try { sessionStorage.removeItem(AGAIN); } catch { /* A private window. */ }
  return all;
}

/**
 * Loads the page again. A browser remembers that a piece of code failed and won't ask for it twice, but what did arrive is
 * kept, so every time there is less left to fetch. Says no when it has tried often enough.
 */
export function startAgain(): boolean {
  let n = RESTARTS;
  try { n = Number(sessionStorage.getItem(AGAIN) ?? 0); if (n < RESTARTS) sessionStorage.setItem(AGAIN, String(n + 1)); } catch { /* Can't count, so better not. */ }
  if (n >= RESTARTS) return false;
  void online().then(() => sleep(500 * 2 ** n)).then(() => location.reload());
  return true;
}
