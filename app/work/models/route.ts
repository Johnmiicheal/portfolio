import { FEATURED, MORE } from "@/content/site";
import { MODELS, type ModelId } from "@/lib/bricks/models";
import { packParts } from "@/lib/bricks/pack";

/**
 * Every project's brick model, as the list of its parts, for the vending machine on the work page. Working out how the
 * bricks of a model go together takes a while, long enough to freeze a page for a moment, so it is done once, when the
 * site is built, and the page only has to fetch the answer.
 */
export const dynamic = "force-static";
export const GET = () => Response.json(Object.fromEntries([...FEATURED, ...MORE].map((p) => [p.slug, packParts(MODELS[p.slug as ModelId]())])));
