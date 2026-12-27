import type { Piece } from "@/content/book";
import { COLORS } from "@/lib/bricks/parts";

const ACROSS = Math.cos(Math.PI / 6), DOWN = 0.5;
const at = (x: number, y: number, z: number): [number, number] => [(x - z) * ACROSS, (x + z) * DOWN - y];
const path = (points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

/** A brick the way a parts list draws it. */
export function BrickIcon({ kind, w, d, h, color }: Piece) {
  const high = h * 0.4, fill = COLORS[color];
  const round = kind === "round" || kind === "cone", studded = round || kind === "brick";
  const pad = 0.12, left = -d * ACROSS - pad, top = -high - (studded ? 0.3 : 0) - pad;
  const width = (w + d) * ACROSS + pad * 2, height = (w + d) * DOWN - top + pad;
  const stud = (x: number, z: number) => {
    const [cx, cy] = at(x + 0.5, high, z + 0.5);
    return (
      <g key={`${x} ${z}`}>
        <path d={`M${cx - 0.36} ${cy} v-.2 a.36 .21 0 0 1 .72 0 v.2 a.36 .21 0 0 1 -.72 0`} fill={fill} />
        <ellipse cx={cx} cy={cy - 0.2} rx={0.36} ry={0.21} fill={fill} />
        <ellipse cx={cx} cy={cy - 0.2} rx={0.36} ry={0.21} fill="#fff" opacity={0.28} />
      </g>
    );
  };
  const r = (w / 2) * 1.2, [mx, my] = at(w / 2, 0, d / 2), tip = kind === "cone" ? 0.42 : r;
  return (
    <svg viewBox={`${left} ${top} ${width} ${height}`} style={{ width: `${Math.min(3.6, width * 0.72)}rem` }} strokeLinejoin="round" stroke="#141414" strokeWidth={0.05} aria-hidden="true">
      {round ? (
        <>
          <path d={`M${mx - r} ${my} A${r} ${r * 0.58} 0 0 0 ${mx + r} ${my} L${mx + tip} ${my - high} A${tip} ${tip * 0.58} 0 0 0 ${mx - tip} ${my - high} Z`} fill={fill} />
          <ellipse cx={mx} cy={my - high} rx={tip} ry={tip * 0.58} fill={fill} />
          <ellipse cx={mx} cy={my - high} rx={tip} ry={tip * 0.58} fill="#fff" opacity={0.28} />
        </>
      ) : (
        <>
          <polygon points={path([at(0, 0, d), at(w, 0, d), at(w, kind === "slope" ? 0.2 : high, d), at(0, kind === "slope" ? 0.2 : high, d)])} fill={fill} />
          <polygon points={path(kind === "slope" ? [at(w, 0, 0), at(w, 0, d), at(w, 0.2, d), at(w, high, 1), at(w, high, 0)] : [at(w, 0, 0), at(w, 0, d), at(w, high, d), at(w, high, 0)])} fill={fill} />
          <polygon points={path([at(w, 0, 0), at(w, 0, d), at(w, kind === "slope" ? 0.2 : high, d), at(w, high, 0)])} fill="#000" opacity={0.22} stroke="none" />
          {kind === "slope" && <polygon points={path([at(0, 0.2, d), at(w, 0.2, d), at(w, high, 1), at(0, high, 1)])} fill={fill} />}
          <polygon points={path([at(0, high, 0), at(w, high, 0), at(w, high, kind === "slope" ? 1 : d), at(0, high, kind === "slope" ? 1 : d)])} fill={fill} />
          <polygon points={path([at(0, high, 0), at(w, high, 0), at(w, high, kind === "slope" ? 1 : d), at(0, high, kind === "slope" ? 1 : d)])} fill="#fff" opacity={0.28} />
        </>
      )}
      {studded && kind !== "cone" && Array.from({ length: d }, (_, z) => Array.from({ length: w }, (_, x) => stud(x, z)))}
    </svg>
  );
}
