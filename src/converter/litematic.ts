import { read, Int32 } from "nbtify";
import {
  check,
  maxBytes,
  maxCells,
  tooLarge,
  vector,
  volume,
  type Region,
  type Compound,
  type Progress,
  type Schematic,
  type JavaState,
} from "./types";
import { inflate, preflight } from "./validation";
import versions from "../mappings/versions.json";
import { unpack } from "./bitPacking";

function object(x: unknown): Compound {
  check(
    x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype,
    "Missing or invalid NBT compound.",
  );
  return x as Compound;
}
function int(x: unknown) {
  check(x instanceof Int32, "Missing or invalid NBT integer.");
  return Number(x);
}
function vec(x: unknown) {
  const c = object(x);
  return vector((i) => int(c["xyz"[i]]));
}
function list(x: unknown) {
  if (x === undefined) return [];
  check(Array.isArray(x), "Invalid NBT list.");
  return x as unknown[];
}
function label(x: unknown) {
  return typeof x === "string" ? x : "";
}
function state(x: unknown): JavaState {
  const c = object(x),
    name = label(c.Name);
  check(
    /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(name) && name.length <= 256,
    "Invalid block identifier.",
  );
  const pairs = Object.entries(object(c.Properties ?? {})).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  check(
    pairs.length <= 64 &&
      pairs.every(
        ([k, v]) => k.length <= 128 && typeof v === "string" && v.length <= 256,
      ),
    "Invalid block properties.",
  );
  return {
    name,
    properties: Object.fromEntries(pairs) as Record<string, string>,
  };
}
export async function parse(
  input: ArrayBuffer,
  progress: Progress = () => {},
): Promise<Schematic> {
  check(
    input.byteLength > 0 && input.byteLength <= maxBytes,
    "Select a nonempty file up to 32 MiB.",
  );
  progress("Decompressing NBT");
  const bytes = await inflate(new Uint8Array(input));
  progress("Parsing schematic");
  preflight(bytes);
  const root = object(
    (
      await read(bytes, {
        endian: "big",
        compression: null,
        rootName: true,
        bedrockLevel: false,
        strict: true,
      })
    ).data,
  );
  const format = int(root.Version),
    dataVersion = int(root.MinecraftDataVersion);
  check(
    [5, 6, 7].includes(format),
    "Unsupported Litematica format " + format + ". Supported formats are 5–7.",
  );
  const version = (versions as Record<number, string>)[dataVersion];
  check(
    version,
    "Unsupported Java data version " +
      dataVersion +
      ". Check Help for supported releases.",
  );
  const meta = object(root.Metadata ?? {}),
    entries = Object.entries(object(root.Regions)).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
  check(entries.length > 0 && entries.length <= 512, "Expected 1–512 regions.");
  const regions: Region[] = [],
    states: JavaState[] = [],
    ids = new Map<string, number>(),
    used = new Set<number>();
  const omitted: Record<string, number> = {};
  let total = 0,
    nonAir = 0,
    tilesCount = 0;
  for (const [name, value] of entries) {
    const r = object(value),
      pos = vec(r.Position),
      signed = vec(r.Size),
      size = vector((i) => Math.abs(signed[i]));
    const min = vector((i) => pos[i] + Math.min(0, signed[i] + 1));
    const cells = volume(size);
    check(cells > 0, "Region dimensions must be nonzero.");
    total += cells;
    check(Number.isSafeInteger(total) && total <= maxCells, tooLarge);
    const raw = list(r.BlockStatePalette);
    check(
      raw.length > 0 && raw.length <= 65536,
      "Expected a block palette with 1–65,536 states.",
    );
    const palette = raw.map((x) => {
      const s = state(x),
        key = JSON.stringify(s);
      let id = ids.get(key);
      if (id === undefined) {
        id = states.length;
        states.push(s);
        ids.set(key, id);
      }
      return id;
    });
    check(states.length <= 32768, "Too many distinct block states.");
    check(
      r.BlockStates instanceof BigInt64Array,
      "Missing BlockStates long array.",
    );
    progress("Decoding block states", regions.length + 1, entries.length);
    const blocks = unpack(r.BlockStates, cells, palette.length);
    const air = palette.map((id) =>
      ["minecraft:air", "minecraft:cave_air", "minecraft:void_air"].includes(
        states[id].name,
      ),
    );
    for (const i of blocks) {
      used.add(palette[i]);
      if (!air[i]) nonAir++;
    }
    const tiles = list(r.TileEntities).map(object);
    tilesCount += tiles.length;
    check(
      tilesCount <= 50000,
      "Too many block entities for browser conversion.",
    );
    for (const field of [
      "Entities",
      "PendingBlockTicks",
      "PendingFluidTicks",
    ]) {
      const n = list(r[field]).length;
      if (n) omitted[field] = (omitted[field] ?? 0) + n;
    }
    regions.push({ name, min, size, palette, blocks, tiles });
  }
  const min = vector((i) => Math.min(...regions.map((r) => r.min[i])));
  const size = vector(
    (i) => Math.max(...regions.map((r) => r.min[i] + r.size[i])) - min[i],
  );
  return {
    regions,
    states,
    omitted,
    info: {
      name: label(meta.Name),
      author: label(meta.Author),
      description: label(meta.Description),
      format,
      dataVersion,
      version,
      min,
      size,
      regions: regions.length,
      volume: total,
      nonAir,
      unique: used.size,
    },
  };
}
