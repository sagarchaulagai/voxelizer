export type Vec = [number, number, number];
export const axes = [0, 1, 2] as const;
export function vector(fn: (i: number) => number): Vec {
  return [fn(0), fn(1), fn(2)];
}
export const volume = ([x, y, z]: Vec) => x * y * z;
export type JavaState = { name: string; properties: Record<string, string> };
export type Compound = Record<string, unknown>;
export interface Region {
  name: string;
  min: Vec;
  size: Vec;
  palette: number[];
  blocks: Uint16Array;
  tiles: Compound[];
}
export interface Info {
  name: string;
  author: string;
  description: string;
  format: number;
  dataVersion: number;
  version: string;
  size: Vec;
  min: Vec;
  regions: number;
  volume: number;
  nonAir: number;
  unique: number;
}
export interface Schematic {
  regions: Region[];
  info: Info;
  states: JavaState[];
  omitted: Record<string, number>;
}
export type Progress = (stage: string, done?: number, total?: number) => void;
export const targets = ["1.26.70", "1.26.20"] as const;
export type Target = (typeof targets)[number];
// Keep the mapping generator and the export gate on the same release boundary.
export function supportsSource(target: Target, dataVersion: number) {
  return target !== "1.26.20" || dataVersion <= 4790; // Java 26.1.2
}
export const defaults = {
  target: targets[0],
  mode: "merge",
  fallback: "air",
  replacement: "stone",
  split: [64, 256, 64] as Vec,
  includeBlockEntities: true,
  strict: false,
} as const;
export interface Options {
  target: Target;
  mode: "merge" | "regions" | "split";
  fallback: "air" | "replace" | "abort";
  replacement: string;
  split: Vec;
  includeBlockEntities: boolean;
  strict: boolean;
}
export type BedState = {
  name: string;
  states: Record<
    string,
    { type: "int" | "byte" | "string"; value: number | string }
  >;
  version: number;
};
export const maxCells = 6_000_000;
export const maxBytes = 32 * 1024 ** 2;
export const tooLarge =
  "This export exceeds the browser memory budget. Try smaller regions or a smaller schematic.";
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
