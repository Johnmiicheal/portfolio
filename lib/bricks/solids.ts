import RAPIER, { type ColliderDesc } from "@dimforge/rapier3d-simd";
import { type Part, PLATE, studsOn } from "./parts";
import { slopeOutline, STUD } from "./shapes";

const SKIN = 0.02;

/** What a part feels like to the touch, around its own middle and before it is turned. */
export function solidOf(part: Part): ColliderDesc {
  const [w, d] = part.turn % 2 ? [part.d, part.w] : [part.w, part.d], high = part.h * PLATE;
  const hull = (points: number[]) => RAPIER.ColliderDesc.convexHull(new Float32Array(points))!;
  /** Pushes a side view out across the width. */
  const across = (outline: readonly (readonly [number, number])[]) => hull(outline.flatMap(([z, y]) => [-w / 2 + SKIN, y, z, w / 2 - SKIN, y, z]));
  const y = high / 2, D = d / 2 - SKIN;
  switch (part.kind) {
    case "slope": return across(slopeOutline(d, high));
    case "ridge": return across([[-D, -y], [D, -y], [D, -y + 0.2], [0, y - 0.2], [-D, -y + 0.2]]);
    case "under": return across([[-D, -y], [-d / 2 + 1, -y], [D, y - 0.2], [D, y], [-D, y]]);
    case "curve": return across([[-D, -y], [D, -y], [D, -y + 0.2], [d * 0.3, y * 0.35], [0, y * 0.8], [-D, y]]);
    case "corner": { const r = w / 2 - SKIN, t = 1 - w / 2; return hull([-r, -y, -r, r, -y, -r, r, -y, r, -r, -y, r, r, -y + 0.2, r, -r, y, -r, t, y, -r, t, y, t, -r, y, t]); }
    case "arch": return RAPIER.ColliderDesc.cuboid(w / 2 - SKIN, 0.2, D).setTranslation(0, y - 0.2, 0);
    case "bar": return RAPIER.ColliderDesc.cylinder(y, 0.16);
    case "flower": return RAPIER.ColliderDesc.cylinder(y, 0.2);
    case "dome": case "cone": case "dish": return RAPIER.ColliderDesc.cylinder(y, (w / 2) * 0.86);
    case "flag": return RAPIER.ColliderDesc.cuboid(w / 2 - SKIN, y, 0.08);
    case "fence": case "net": return RAPIER.ColliderDesc.cuboid(w / 2 - SKIN, y, 0.15);
    case "wheel": return RAPIER.ColliderDesc.cuboid(w / 2 - 0.06, y, y);
  }
  // Loose bricks lie on top of the studs, not in them, so the studs count.
  const studs = studsOn(part) ? STUD.high : 0;
  return part.kind === "round" || part.kind === "leaf"
    ? RAPIER.ColliderDesc.cylinder((high + studs) / 2, w / 2 - SKIN).setTranslation(0, studs / 2, 0)
    : RAPIER.ColliderDesc.cuboid(w / 2 - SKIN, (high + studs) / 2, D).setTranslation(0, studs / 2, 0);
}
