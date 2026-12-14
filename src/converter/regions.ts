import {
  axes,
  check,
  maxCells,
  tooLarge,
  vector,
  volume,
  type Region,
  type Schematic,
  type Vec,
  type Options,
} from "./types";
export type Part = { min: Vec; size: Vec; regions: Region[] };
export function plan(s: Schematic, o: Options): Part[] {
  const { min, size } = s.info;
  if (o.mode === "merge") {
    check(
      volume(size) <= maxCells,
      "The merged area exceeds 6 million cells. Export regions separately or split into smaller chunks.",
    );
    return [{ min, size, regions: s.regions }];
  }
  if (o.mode === "regions")
    return s.regions.map((r) => ({ min: r.min, size: r.size, regions: [r] }));
  const step = o.split;
  check(
    step.length === 3 &&
      step.every((n) => Number.isInteger(n) && n > 0 && n <= 4096),
    "Chunk dimensions must be integers from 1 to 4096.",
  );
  const chunks = new Map<string, Part>();
  let total = 0;
  for (const r of s.regions) {
    const lo = vector((i) => Math.floor((r.min[i] - min[i]) / step[i]));
    const hi = vector((i) =>
      Math.floor((r.min[i] - min[i] + r.size[i] - 1) / step[i]),
    );
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const cell = [x, y, z],
            key = cell.join(",");
          let part = chunks.get(key);
          if (!part) {
            const offset = vector((i) => step[i] * cell[i]);
            part = {
              min: vector((i) => min[i] + offset[i]),
              size: vector((i) => Math.min(size[i] - offset[i], step[i])),
              regions: [],
            };
            total += volume(part.size);
            check(total <= maxCells, tooLarge);
            chunks.set(key, part);
            check(
              chunks.size <= 512,
              "More than 512 files. Increase the chunk dimensions.",
            );
          }
          part.regions.push(r);
        }
  }
  return [...chunks.values()];
}
export function contains(part: Pick<Part, "min" | "size">, p: Vec) {
  return axes.every(
    (i) => p[i] >= part.min[i] && p[i] < part.min[i] + part.size[i],
  );
}
export function bedIndex([x, y, z]: Vec, [, h, d]: Vec) {
  return (x * h + y) * d + z;
}
export function raster(part: Part) {
  const out = new Int32Array(volume(part.size)).fill(-1);
  let overlaps = 0;
  for (const r of part.regions) {
    const delta = vector((i) => r.min[i] - part.min[i]);
    const lo = vector((i) => Math.max(0, -delta[i])),
      hi = vector((i) => Math.min(r.size[i], part.size[i] - delta[i]));
    for (let y = lo[1]; y < hi[1]; y++)
      for (let z = lo[2]; z < hi[2]; z++) {
        let source = (y * r.size[2] + z) * r.size[0] + lo[0];
        let dest = bedIndex(
          [lo[0] + delta[0], y + delta[1], z + delta[2]],
          part.size,
        );
        for (let x = lo[0]; x < hi[0]; x++) {
          if (out[dest] !== -1) overlaps++;
          out[dest] = r.palette[r.blocks[source++]];
          dest += part.size[1] * part.size[2];
        }
      }
  }
  return { out, overlaps };
}
