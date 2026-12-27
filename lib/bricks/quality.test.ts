import { describe, expect, test } from "bun:test";
import { BEST, Governor, guess, LEVELS } from "./quality";

describe("guessing how fast a machine is", () => {
  const cases: [string, number | undefined, number | undefined, number][] = [
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", 8, 8, BEST], ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)", 8, 12, BEST],
    ["ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)", 8, 8, 1], ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11, D3D11)", 8, 8, 2], ["ANGLE (Intel, Mesa Intel(R) HD Graphics 520, OpenGL 4.6)", 4, 4, 1],
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 4090)", 4, 16, 1], ["Google SwiftShader", 8, 8, 0], ["Something nobody has heard of", undefined, undefined, 2], ["Apple GPU", undefined, 2, 1],
  ];
  for (const [card, memory, cores, level] of cases) test(`${card.slice(0, 60)}, ${memory ?? "?"} GB`, () => expect(guess({ card, ...(memory && { memory }), ...(cores && { cores }) })).toBe(level));
});

describe("keeping it smooth", () => {
  /** A machine that takes this long for a frame at every level, for this many seconds. */
  const play = (governor: Governor, costs: readonly number[], seconds: number) => { for (let t = 0; t < seconds * 1000;) { const long = Math.max(16.7, costs[governor.level]!); governor.frame(long); t += long; } };

  test("does less until it fits, and stays there", () => {
    const went: number[] = [], governor = new Governor(BEST, (l) => went.push(l));
    play(governor, [12, 15, 28, 55], 90);
    expect(went).toEqual([2, 1]);
  });
  test("does more when there is room, one step at a time", () => {
    const went: number[] = [], governor = new Governor(1, (l) => went.push(l));
    play(governor, [5, 6, 8, 12], 60);
    expect(went).toEqual([2, 3]);
  });
  test("tries a better level once, and doesn't go back and forth", () => {
    const went: number[] = [], governor = new Governor(1, (l) => went.push(l));
    play(governor, [10, 14, 34, 60], 300);
    expect(went).toEqual([2, 1]);
  });
  test("doesn't mind a hiccup, or a tab that was asleep", () => {
    const went: number[] = [], governor = new Governor(BEST, (l) => went.push(l));
    for (let i = 0; i < 4000; i++) governor.frame(i % 90 === 0 ? 120 : i % 700 === 0 ? 5000 : 16.7);
    expect(went).toEqual([]);
  });
  test("every level asks for less than the one above it", () => { for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i]!.dots).toBeGreaterThan(LEVELS[i - 1]!.dots); });
});
