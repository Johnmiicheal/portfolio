import { BufferAttribute, type BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { COLORS, type Part, PLATE, yaw } from "./parts";
import { formOf, piecesOf } from "./shapes";
import { handOver, softBox, weld } from "./soft";

const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.07) => softBox(w, h, d, r).translate(x, y, z);

function dyed(g: BufferGeometry, color: Color): BufferGeometry {
  const rgb = new Float32Array(g.getAttribute("position").count * 3);
  for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
  g.deleteAttribute("uv");
  return g.setAttribute("color", new BufferAttribute(rgb, 3));
}
function cast(shapes: readonly BufferGeometry[]): Mesh {
  const mesh = new Mesh(handOver(weld(shapes)), plastic);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** One object in as many colours as it needs, drawn in one go. */
export const tinted = (made: readonly (readonly [color: string, shapes: readonly BufferGeometry[]])[]): Mesh => cast(made.flatMap(([color, shapes]) => { const c = new Color(color); return shapes.map((g) => dyed(g, c)); }));

/** A model that moves as one, for boats and the like. It looks like bricks, but it doesn't come apart. Seen `near`, the studs are rounder. */
export function mould(parts: readonly Part[], near = false): Group {
  const root = new Group();
  root.add(cast(parts.flatMap((part) => {
    const { form, quarters } = formOf(part), at = [part.x + part.w / 2, (part.y + part.h / 2) * PLATE, part.z + part.d / 2] as const;
    return piecesOf(form, { finish: "full", near }).map(({ g, tint }) => dyed(g.clone().applyQuaternion(yaw(quarters)).translate(...at), new Color(COLORS[tint ?? part.color])));
  })));
  return root;
}

/** Lets go of the shapes. The material is shared by everything here, so it stays. */
export const melt = (root: Object3D) => root.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
