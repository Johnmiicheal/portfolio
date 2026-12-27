/**
 * Leaving a page. What is built on a page (the street sign, the vending machine, the phone box, the meadow) arrives with
 * some ceremony, and it goes with some too: asked to leave, it is seen going, and only then does the page turn. Each says
 * here how it goes; the links that change the page ask here before they do.
 */

/** How something leaves: given the page being gone to, it goes, and says when it has gone. */
type Leave = (to: string) => Promise<void> | void;

/** The longest a page turn is held up for it. Whatever hasn't gone by then is left behind. */
const PATIENCE = 900;

const going = new Set<Leave>();
let busy = false;

/** Says how something on this page leaves. What is given back takes it off again, for when it is gone for good. */
export function onLeave(how: Leave): () => void {
  going.add(how);
  return () => { going.delete(how); };
}

/** Whether anything on this page has a way of leaving. */
export const hasLeavers = () => going.size > 0;

/**
 * Everything on the page leaves, all at once; done when the last of it has gone. False if a leave is already under way,
 * so a second click on the way out does nothing.
 */
export async function leave(to: string): Promise<boolean> {
  if (busy) return false;
  busy = true;
  try {
    const all = Promise.all([...going].map(async (how) => { try { await how(to); } catch { /* It stays; the page turns anyway. */ } }));
    await Promise.race([all, new Promise((done) => setTimeout(done, PATIENCE))]);
  } finally {
    // Only while it is going: once it has gone the page turns, and a click after that is a new choice, never a lost one.
    busy = false;
  }
  return true;
}
