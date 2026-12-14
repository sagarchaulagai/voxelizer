import { it, expect, describe } from "vitest";
import { read, write, Int32 as I, Int8 } from "nbtify";
import { read as holo } from "nbtify-readonly-typeless";
import { unzipSync } from "fflate";
import { parse } from "../src/converter/litematic";
import { unpack } from "../src/converter/bitPacking";
import { convert } from "../src/converter/convert";
import { defaults, type Vec, type Options } from "../src/converter/types";
import { basic, translate } from "../src/converter/blockMapper";
const xyz = ([x, y, z]: Vec) => ({ x: new I(x), y: new I(y), z: new I(z) });
const state = (name: string, Properties: Record<string, string> = {}) => ({
  Name: "minecraft:" + name,
  Properties,
});
const air = state("air"),
  stone = state("stone"),
  glass = state("glass");
const region = (
  size: Vec = [1, 1, 1],
  pos: Vec = [0, 0, 0],
  palette = [stone],
  words = [0n],
) => ({
  Position: xyz(pos),
  Size: xyz(size),
  BlockStatePalette: palette,
  BlockStates: BigInt64Array.from(words),
});
const fixture = async (Regions: object, version = 3955, format = 7) =>
  new Uint8Array(
    await write(
      {
        Version: new I(format),
        MinecraftDataVersion: new I(version),
        Metadata: { Name: "Garden", Author: "Test" },
        Regions,
      },
      { endian: "big", compression: "gzip", rootName: "" },
    ),
  ).buffer;
async function run(Regions: object, opt: Partial<Options> = {}) {
  const s = await parse(await fixture(Regions));
  return convert(s, { ...defaults, ...opt }, "garden.litematic");
}
type Output = {
  size: Int32Array;
  format_version: number;
  structure_world_origin: Int32Array;
  structure: {
    block_indices: Int32Array[];
    entities: unknown[];
    palette: {
      default: {
        block_palette: {
          name: string;
          version: number;
          states: Record<string, string | number>;
        }[];
        block_position_data: Record<
          string,
          { block_entity_data: Record<string, unknown> }
        >;
      };
    };
  };
};
async function decode(data: Uint8Array) {
  const raw = (
    await holo(data, {
      endian: "little",
      compression: null,
      rootName: true,
      bedrockLevel: false,
      strict: true,
    })
  ).data as unknown as Output;
  expect(raw.format_version).toBe(1);
  expect(raw.size).toBeInstanceOf(Int32Array);
  expect([...raw.structure_world_origin]).toEqual([0, 0, 0]);
  expect(raw.structure.entities).toEqual([]);
  const layers = raw.structure.block_indices;
  expect(layers).toHaveLength(2);
  const palette = raw.structure.palette.default.block_palette;
  for (const l of layers) {
    expect(l).toHaveLength(raw.size.reduce((a, b) => a * b, 1));
    expect(l.every((v) => v >= -1 && v < palette.length)).toBe(true);
  }
  return {
    size: [...raw.size],
    layers,
    palette,
    tiles: raw.structure.palette.default.block_position_data,
    names: layers.map((l) =>
      Array.from(l, (i) => palette[i]?.name?.slice(10) ?? null),
    ),
  };
}
describe("golden coordinates", () => {
  it("single block, valid format 1 lists and version", async () => {
    const result = await run({ One: region() });
    const { layers, palette } = await decode(result.data!);
    expect(palette).toEqual([
      { name: "minecraft:stone", states: {}, version: 18168865 },
    ]);
    expect(layers.map((l) => [...l])).toEqual([[0], [-1]]);
    expect(result.report.counts.exact).toBe(1);
  });
  it("transposes an asymmetric 2x2x3 block array without mirroring negative dimensions", async () => {
    // 2-bit digits in little-endian order: 0 1 2 3 | 1 2 3 0 | 2 3 0 1
    const out = await run({
      A: region(
        [-2, 2, -3],
        [-3, -2, 8],
        [air, stone, glass, state("dirt")],
        [0x4e39e4n],
      ),
    });
    expect(out.report.info.min).toEqual([-4, -2, 6]);
    const { size, names } = await decode(out.data!);
    expect(size).toEqual([2, 2, 3]);
    expect(names[0]).toEqual([
      "air",
      "glass",
      "stone",
      "dirt",
      "glass",
      "air",
      "stone",
      "dirt",
      "glass",
      "air",
      "dirt",
      "stone",
    ]);
  });
  it("preserves gaps, explicit air and deterministic overlaps", async () => {
    const out = await run({
      Z: region([1, 1, 1], [-2, 0, 0], [air]),
      A: region([2, 1, 1], [-2, 0, 0]),
      B: region([1, 1, 1], [1, 0, 0]),
    });
    expect(out.report.counts.overlaps).toBe(1);
    const { names, palette } = await decode(out.data!);
    expect(names[0]).toEqual(["air", "stone", null, "stone"]);
    expect(palette).toHaveLength(2);
  });
  it("splits on the normalized grid with offsets and correct edge sizes", async () => {
    const out = await run(
      { A: region([3, 1, 1], [-5, 0, 1], [air, stone], [16n]) },
      { mode: "split", split: [2, 1, 1] },
    );
    const zip = unzipSync(out.data!);
    expect(
      JSON.parse(new TextDecoder().decode(zip["manifest.json"])).files[1]
        .offset,
    ).toEqual([2, 0, 0]);
    expect((await decode(zip["garden_002.mcstructure"])).names[0]).toEqual([
      "stone",
    ]);
  });
  it("does not allocate a sparse bounding volume", async () => {
    const regions = { A: region(), B: region([1, 1, 1], [8000000, 0, 0]) };
    await expect(run(regions)).rejects.toThrow(/merged/);
    for (const mode of ["split", "regions"] as const) {
      const out = await run(regions, { mode });
      expect(out.report.manifest.files).toHaveLength(2);
      expect(out.report.manifest.files[1].offset[0]).toBe(8000000);
    }
  });
});
it.each([1, 2, 4, 5, 8, 9, 17, 35, 100, 257, 65536])(
  "unpacks signed words at palette size %i",
  (n) => {
    const bits = Math.max(2, Math.ceil(Math.log2(n)));
    const ids = Array.from({ length: 143 }, (_, i) =>
      i % 3 === 0 ? n - 1 : i % n,
    );
    const binary = ids
      .map((i) => i.toString(2).padStart(bits, "0"))
      .reverse()
      .join("")
      .padStart(Math.ceil((ids.length * bits) / 64) * 64, "0");
    const words = binary
      .match(/.{64}/g)!
      .reverse()
      .map((s) => BigInt("0b" + s));
    expect([...unpack(BigInt64Array.from(words), ids.length, n)]).toEqual(ids);
  },
);
it("maps axes, waterlogged stairs and top slabs with typed states", async () => {
  const out = await run(
    {
      A: region(
        [3, 1, 1],
        [0, 0, 0],
        [
          state("oak_log", { axis: "z" }),
          state("oak_stairs", {
            half: "top",
            facing: "north",
            waterlogged: "true",
            shape: "straight",
          }),
          state("oak_slab", { type: "top", waterlogged: "false" }),
        ],
        [36n],
      ),
    },
    { target: "1.26.20" },
  );
  const { names, palette, layers } = await decode(out.data!);
  expect(names[1]).toEqual([null, "water", null]);
  expect(palette[0].states.pillar_axis).toBe("z");
  expect(palette[layers[0][2]].states["minecraft:vertical_half"]).toBe("top");
  expect(palette[1].states).toMatchObject({
    weirdo_direction: 3,
    upside_down_bit: 1,
  });
  const typed = (await read<Output>(out.data!, { endian: "little" })).data
    .structure.palette.default.block_palette[1].states;
  expect(typed.upside_down_bit).toBeInstanceOf(Int8);
  expect(typed.weirdo_direction).toBeInstanceOf(I);
  expect(out.report.counts.approximate).toBe(1);
});
it("reports unsupported IDs and invalid properties with configurable fallback", async () => {
  const r = {
    A: region(
      [3, 1, 1],
      [0, 0, 0],
      [
        { Name: "mod:unknown", Properties: {} },
        state("oak_log", { axis: "w" }),
      ],
      [4n],
    ),
  };
  const out = await run(r);
  expect(out.report.counts.unsupported).toBe(3);
  expect(out.report.issues.map((i) => [i.category, i.count])).toEqual([
    ["unsupported", 2],
    ["properties", 1],
  ]);
  expect((await decode(out.data!)).names[0]).toEqual(["air", "air", "air"]);
  expect(
    (
      await decode(
        (await run(r, { fallback: "replace", replacement: "glass" })).data!,
      )
    ).palette[0].name,
  ).toBe("minecraft:glass");
  expect((await run(r, { fallback: "abort" })).data).toBeUndefined();
  expect((await run(r, { strict: true })).report.aborted).toBe(true);
});
it("does not allow newer states on older releases", () => {
  expect(
    translate(
      { name: "minecraft:pale_oak_planks", properties: {} },
      3465,
      basic("air"),
    ).status,
  ).toBe("properties");
});
it("preserves text and bed color, drops inventories and counts gameplay omissions", async () => {
  const a = {
    ...region(
      [3, 1, 1],
      [0, 0, 0],
      [
        state("oak_sign", { rotation: "0", waterlogged: "false" }),
        state("red_bed", { part: "foot", occupied: "false", facing: "east" }),
        stone,
      ],
      [36n],
    ),
    TileEntities: [
      {
        id: "minecraft:sign",
        ...xyz([0, 0, 0]),
        front_text: { messages: ['{"text":"Hi"}', '"Test"'] },
      },
      { id: "minecraft:chest", ...xyz([2, 0, 0]), Items: [] },
    ],
    Entities: [{}],
    PendingBlockTicks: [{}],
  };
  const out = await run({ a });
  const { tiles } = await decode(out.data!);
  expect(tiles[0].block_entity_data.FrontText).toMatchObject({
    Text: "Hi\nTest",
  });
  expect(tiles[1].block_entity_data.color).toBe(14);
  expect(tiles[2]).toBeUndefined();
  expect(out.report.counts.omittedTiles).toBe(1);
  expect(out.report.omitted).toEqual({ Entities: 1, PendingBlockTicks: 1 });
  expect(
    (await run({ a }, { strict: true })).data as unknown as Output,
  ).toBeUndefined();
});
it("accepts an air-only region", async () =>
  expect(
    (await run({ a: region([1, 1, 1], [0, 0, 0], [air]) })).report.info.nonAir,
  ).toBe(0));
it.each([
  {},
  { A: region([0, 1, 1]) },
  { A: region([2 ** 30, 2 ** 30, 8]) },
  { A: region([1, 1, 1], [0, 0, 0], [stone], [3n]) },
  { A: region([1, 1, 1], [0, 0, 0], [], []) },
  { A: region([60, 1, 1]) },
])(
  "rejects invalid regions %#",
  async (r) => await expect(run(r)).rejects.toThrow(),
);
it("rejects corrupt gzip, NBT, unsupported versions and malicious lengths", async () => {
  for (const bytes of [
    [31, 139, 8, 0],
    [10, 0, 0, 7, 0, 0, 127, 255, 255, 255, 0],
    [10, 0, 0, 9, 0, 1, 55, 10, 127, 255, 255, 255],
    [10, 0, 0, 0],
  ])
    await expect(parse(Uint8Array.from(bytes).buffer)).rejects.toThrow();
  await expect(parse(await fixture({ a: region() }, 9999))).rejects.toThrow(
    /version/,
  );
  await expect(parse(await fixture({ a: region() }, 3955, 12))).rejects.toThrow(
    /format/,
  );
});

it.each([
  [4786, "26.1"],
  [4788, "26.1.1"],
  [4790, "26.1.2"],
] as const)(
  "preserves Java data version %i on both Bedrock targets",
  async (version, label) => {
    const a = region(
      [-2, -1, 1],
      [0, 0, 0],
      [stone, state("oak_log", { axis: "z" })],
      [4n],
    );
    const schematic = await parse(await fixture({ a }, version));
    for (const target of ["1.26.20", "1.26.70"] as const) {
      const out = convert(
        schematic,
        { ...defaults, target },
        "hotfix.litematic",
      );
      expect(out.report.info).toMatchObject({
        dataVersion: version,
        version: label,
      });
      expect(out.report.counts.unsupported).toBe(0);
      const { names, palette } = await decode(out.data!);
      expect(names[0]).toEqual(["stone", "oak_log"]);
      expect(palette[1].states.pillar_axis).toBe("z");
    }
  },
);

it("keeps older note blocks without accepting instruments introduced later", async () => {
  const instrument = (value: string) =>
    state("note_block", { instrument: value, note: "2", powered: "false" });
  const a = region(
    [3, 1, 1],
    [0, 0, 0],
    [instrument("harp"), instrument("basedrum"), instrument("trumpet")],
    [36n],
  );
  const older = await parse(await fixture({ a }, 4671));
  const newer = await parse(await fixture({ a }, 4790));
  for (const target of ["1.26.20", "1.26.70"] as const) {
    const oldResult = convert(older, { ...defaults, target }, "older");
    expect(oldResult.report.counts).toMatchObject({
      unsupported: 1,
      approximate: 2,
    });
    expect(
      oldResult.report.issues.find((i) => i.category === "properties")?.source
        .properties.instrument,
    ).toBe("trumpet");
    expect((await decode(oldResult.data!)).names[0]).toEqual([
      "noteblock",
      "noteblock",
      "air",
    ]);
    const newResult = convert(newer, { ...defaults, target }, "newer");
    expect(newResult.report.counts.unsupported).toBe(0);
    expect((await decode(newResult.data!)).names[0]).toEqual([
      "noteblock",
      "noteblock",
      "noteblock",
    ]);
  }
});
it("keeps unknown saves between supported patches out of the allowlist", async () => {
  await expect(parse(await fixture({ a: region() }, 4789))).rejects.toThrow(
    /Unsupported Java data version 4789/,
  );
});
it("preserves Bedrock 1.26.70 stair corners and redstone connections from Java 26.3", async () => {
  const a = region(
    [2, 1, 1],
    [0, 0, 0],
    [
      state("oak_stairs", {
        facing: "north",
        half: "top",
        shape: "inner_left",
        waterlogged: "true",
      }),
      state("redstone_wire", {
        east: "up",
        north: "side",
        power: "4",
        south: "none",
        west: "side",
      }),
    ],
    [4n],
  );
  const s = await parse(await fixture({ a }, 5023));
  const { palette, layers, names } = await decode(
    convert(s, defaults, "test").data!,
  );
  expect(palette[0].states["minecraft:corner"]).toBe("inner_left");
  expect(palette[layers[0][1]].states).toMatchObject({
    redstone_east: "up",
    redstone_north: "side",
    redstone_signal: 4,
  });
  expect(names[1]).toEqual(["water", null]);
  expect(() => convert(s, { ...defaults, target: "1.26.20" }, "test")).toThrow(
    /1.26.70/,
  );
});
it("stops on lossy states in strict mode, even without any block entities", async () => {
  const a = region(
    [1, 1, 1],
    [0, 0, 0],
    [state("chest", { type: "right", facing: "north", waterlogged: "false" })],
  );
  const result = await run({ a }, { strict: true });
  expect(result.report.counts.approximate).toBe(1);
  expect(result.data).toBeUndefined();
});
it("handles signed regions named with Java modified UTF-8", async () => {
  const out = await run(
    { "Tree 🌲": region([-1, -1, -1]) },
    { mode: "regions" },
  );
  expect(out.report.manifest.files[0].region).toBe("Tree 🌲");
});
it("accepts an uncompressed NBT root but rejects excess nesting", async () => {
  const { gunzipSync } = await import("node:zlib");
  const data = gunzipSync(await fixture({ a: region() }));
  expect((await parse(new Uint8Array(data).buffer)).info.volume).toBe(1);
  const deep = Array.from({ length: 51 }, () => [10, 0, 0]).flat();
  await expect(
    parse(Uint8Array.from([...deep, ...Array(51).fill(0)]).buffer),
  ).rejects.toThrow(/nesting/);
});
it("rejects large gzip expansion while streaming", async () => {
  const { gzipSync } = await import("node:zlib");
  await expect(
    parse(
      new Uint8Array(gzipSync(new Uint8Array(32 * 1024 * 1024 + 1))).buffer,
    ),
  ).rejects.toThrow(/32 MiB/);
});
it("normalizes grass only for releases before the short_grass rename", async () => {
  const regions = { a: region([1, 1, 1], [0, 0, 0], [state("grass")]) };
  for (const target of ["1.26.20", "1.26.70"] as const) {
    const s = await parse(await fixture(regions, 3578));
    const out = convert(s, { ...defaults, target }, "grass.litematic");
    expect((await decode(out.data!)).names[0]).toEqual(["short_grass"]);
    expect((await run(regions, { target })).report.counts.unsupported).toBe(1);
  }
});
