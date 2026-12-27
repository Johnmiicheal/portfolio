import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from "three";

type Light = { readonly power: number; readonly size: readonly [number, number, number]; readonly at: readonly [number, number, number] };
/** A room to light things with: how bright its walls and floor are, and the lights in it. */
export type Room = { readonly walls: number; readonly floor?: number; readonly lights: readonly Light[] };

/** A photo studio: one big soft light overhead, a strip to the side for a glint on the studs, dim walls. Plastic looks like plastic in it. */
const PHOTO: Room = {
  walls: 0.55,
  lights: [{ power: 5, size: [16, 0.5, 12], at: [-5, 18, -4] }, { power: 3, size: [0.5, 8, 3], at: [-18, 5, 6] }, { power: 2.2, size: [0.5, 8, 12], at: [18, 5, 0] }],
};

/** What shiny things see all round them, made from a room of glowing boxes. The photo studio unless another room is given. */
export function studio(renderer: WebGLRenderer, { walls, floor, lights }: Room = PHOTO): Texture {
  const room = new Scene();
  const box = (power: number, size: readonly [number, number, number], at: readonly [number, number, number], inside = false) => {
    const m = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(power), ...(inside && { side: BackSide }) }));
    m.position.set(...at);
    room.add(m);
  };
  box(walls, [40, 40, 40], [0, 0, 0], true);
  if (floor !== undefined) box(floor, [40, 0.5, 40], [0, -19, 0]);
  for (const { power, size, at } of lights) box(power, size, at);
  const pmrem = new PMREMGenerator(renderer), map = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  room.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return map;
}
