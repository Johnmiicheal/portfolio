import type { Color } from "./parts";

export type Cell = { level: number; color: Color; smooth: boolean };
export type Slab = { x: number; z: number; w: number; d: number; cell: Cell };

/** The land: how high each stud of it is, in plates, what colour, and whether it is paved. No cell means sea. */
export class Ground {
  private readonly cells: (Cell | undefined)[];
  constructor(readonly w: number, readonly d: number) { this.cells = Array(w * d); }
  at(x: number, z: number): Cell | undefined { return x < 0 || z < 0 || x >= this.w || z >= this.d ? undefined : this.cells[z * this.w + x]; }
  level = (x: number, z: number) => this.at(x, z)?.level ?? 0;
  set(x: number, z: number, cell: Cell) { if (x >= 0 && z >= 0 && x < this.w && z < this.d) this.cells[z * this.w + x] = cell; }
  /** Repaints a patch. A function can leave a cell alone by giving back nothing. */
  fill(x: number, z: number, w: number, d: number, cell: Cell | ((x: number, z: number) => Cell | undefined)) {
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) { const c = typeof cell === "function" ? cell(i, j) : cell; if (c) this.set(i, j, c); }
  }

  /** Cuts the land into slabs that share everything, none longer than `most`. */
  slabs(most: (cell: Cell) => number, same: (a: Cell, b: Cell) => boolean): Slab[] {
    const done = new Uint8Array(this.w * this.d), out: Slab[] = [];
    for (let z = 0; z < this.d; z++) for (let x = 0; x < this.w; x++) {
      const cell = this.at(x, z);
      if (!cell || done[z * this.w + x]) continue;
      const limit = most(cell), free = (i: number, j: number) => { const c = this.at(i, j); return !!c && !done[j * this.w + i] && same(cell, c); };
      let w = 1, d = 1;
      while (w < limit && free(x + w, z)) w++;
      grow: while (d < limit) { for (let i = 0; i < w; i++) if (!free(x + i, z + d)) break grow; d++; }
      for (let j = z; j < z + d; j++) done.fill(1, j * this.w + x, j * this.w + x + w);
      out.push({ x, z, w, d, cell });
    }
    return out;
  }
}
