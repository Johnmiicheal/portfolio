import { mock } from "bun:test";
import RAPIER from "@dimforge/rapier3d-simd-compat";

// The site loads the physics engine as a .wasm file, which bun can't import. This is the same engine with the file inlined.
await RAPIER.init();
mock.module("@dimforge/rapier3d-simd", () => ({ ...RAPIER, default: RAPIER }));
