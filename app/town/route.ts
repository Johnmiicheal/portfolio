import { pack } from "@/lib/bricks/pack";
import { buildTown } from "@/lib/bricks/town";

/** Laying three thousand bricks so they all hold takes a while, so it is done once, when the site is built. */
export const dynamic = "force-static";
export const GET = () => Response.json(pack(buildTown()));
