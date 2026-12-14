import { read, Int8, Int32 } from "nbtify";
import { gzipSync, strToU8 } from "fflate";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import type { BedState } from "../src/converter/types.ts";
import { supportsSource, targets } from "../src/converter/types.ts";
const sources = {
  "1.26.70": {
    geyser: "03224e6f18805cfccff3bea37770320cb62193d2",
    java: "26.3",
  },
  "1.26.20": {
    geyser: "021e45045e00bb65d73477c01052276caf9bf92a",
    java: "26.1",
  },
};
const recent = "312f3cada17a7d9e2e1a1834fe26f17296163096";
const prism = "f389277c216ea12241899bc2229f24ad891ca425";
async function download(path: string) {
  const res = await fetch("https://raw.githubusercontent.com/" + path);
  if (!res.ok) throw Error(path + " " + res.status);
  return new Uint8Array(await res.arrayBuffer());
}
async function json<T>(path: string, commit = prism): Promise<T> {
  return JSON.parse(
    new TextDecoder().decode(
      await download(
        "PrismarineJS/minecraft-data/" + commit + "/data/" + path + ".json",
      ),
    ),
  );
}
type Block = {
  name: string;
  minStateId: number;
  maxStateId: number;
  states: {
    name: string;
    type: string;
    num_values: number;
    values?: string[];
  }[];
};
type Mapping = {
  bedrock_identifier?: string;
  state?: Record<string, Int8 | Int32 | string>;
};
type Schema = [string, string[]][];
function schema(b: Block): Schema {
  return b.states.map((s) => {
    const values = s.type === "bool" ? ["true", "false"] : s.values;
    assert(values?.length === s.num_values, "Missing values on " + b.name);
    return [s.name, values];
  });
}
const paths = (
  await json<{ pc: Record<string, { blocks: string }> }>("dataPaths")
).pc;
// The 26.1 hotfixes have distinct save IDs but identical block registries and
// property definitions. See THIRD_PARTY_NOTICES.md for the compared revisions.
for (const v of ["26.1.1", "26.1.2"]) paths[v] = paths["26.1"];
for (const v of ["26.2", "26.3"]) paths[v] = { blocks: "pc/" + v };
const releases = await json<
  { minecraftVersion: string; dataVersion: number }[]
>("pc/common/protocolVersions");
const versions: Record<number, string> = {};
for (const v of releases)
  if (
    /^(1\.2[01]|26\.[123])(\.\d+)?$/.test(v.minecraftVersion) &&
    paths[v.minecraftVersion]
  )
    versions[v.dataVersion] = v.minecraftVersion;
const files = [...new Set(Object.values(versions).map((v) => paths[v].blocks))];
const registries = new Map(
  await Promise.all(
    files.map(
      async (f) =>
        [
          f,
          await json<Block[]>(
            f + "/blocks",
            /^pc\/26\.[23]$/.test(f) ? recent : prism,
          ),
        ] as const,
    ),
  ),
);
for (const target of targets) {
  const { geyser, java } = sources[target];
  const blocks = registries.get("pc/" + java)!;
  const raw = await download("GeyserMC/mappings/" + geyser + "/blocks.nbt");
  const mappings = (
    await read<{ bedrock_mappings: Mapping[] }>(raw, {
      compression: "gzip",
      endian: "big",
    })
  ).data.bedrock_mappings;
  assert.equal(mappings.length, blocks.at(-1)!.maxStateId + 1);
  const bedrock = await json<BedState[]>("bedrock/" + target + "/blockStates");
  function signature(name: string, states: BedState["states"]) {
    return JSON.stringify([
      name,
      Object.entries(states)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, v.type, v.value]),
    ]);
  }
  const valid = new Map(bedrock.map((b) => [signature(b.name, b.states), b]));
  const palette: BedState[] = [],
    ids = new Map<BedState, number>();
  const table: Record<
    string,
    {
      schema: Schema;
      versions: number[];
      ids: number[];
      limits?: Record<number, Record<string, string[]>>;
    }
  > = {};
  const counts = new Map<string, number>(),
    rejected = new Set<string>();
  let missed = 0,
    offset = 0;
  const dictionaries = new Map(
    [...registries].map(([path, list]) => [
      path,
      new Map(list.map((b) => [b.name, b])),
    ]),
  );
  const underwater = [
    "kelp",
    "kelp_plant",
    "seagrass",
    "tall_seagrass",
    "bubble_column",
  ];
  for (const b of blocks) {
    const props = schema(b);
    assert.equal(b.minStateId, offset);
    const length = props.reduce((n, [, v]) => n * v.length, 1);
    assert.equal(length, b.maxStateId - b.minStateId + 1);
    const limits: Record<number, Record<string, string[]>> = {};
    const supported = Object.keys(versions)
      .map(Number)
      .filter((n) => {
        const old = dictionaries.get(paths[versions[n]].blocks)!.get(b.name);
        if (
          !old ||
          !supportsSource(target, n) ||
          old.states.length !== props.length
        )
          return false;
        // New values (e.g. trumpet instruments) need not invalidate older states.
        // Rank using the target order, but only admit values the source had.
        const restricted: Record<string, string[]> = {};
        for (const [name, values] of schema(old)) {
          const latest = props.find((p) => p[0] === name)?.[1];
          if (!latest || !values.every((value) => latest.includes(value)))
            return false;
          if (latest.length !== values.length) restricted[name] = values;
        }
        if (Object.keys(restricted).length) limits[n] = restricted;
        return true;
      });
    const refs: number[] = [];
    for (let i = 0; i < length; i++) {
      const m = mappings[offset++],
        name = m.bedrock_identifier ?? b.name;
      const states: BedState["states"] = {};
      for (const [key, val] of Object.entries(m.state ?? {})) {
        assert(
          typeof val === "string" ||
            val instanceof Int8 ||
            val instanceof Int32,
        );
        states[key] = {
          type:
            typeof val === "string"
              ? "string"
              : val instanceof Int8
                ? "byte"
                : "int",
          value: typeof val === "string" ? val : Number(val),
        };
      }
      const entry = valid.get(signature(name, states));
      if (!entry) {
        rejected.add(name);
        missed++;
        refs.push(-1);
        continue;
      }
      let id = ids.get(entry);
      if (id === undefined) {
        id = palette.length;
        ids.set(entry, id);
        palette.push(entry);
      }
      let water = underwater.includes(b.name),
        rank = i;
      for (const [key, vals] of [...props].reverse()) {
        if (key === "waterlogged") water = vals[rank % vals.length] === "true";
        rank = Math.floor(rank / vals.length);
      }
      const ref = 2 * id + Number(water);
      refs.push(ref);
      const key = String(ref);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    table[b.name] = { schema: props, versions: supported, ids: refs };
    if (Object.keys(limits).length) table[b.name].limits = limits;
  }
  // Mark many-to-one mappings, even across different Java identifiers.
  for (const t of Object.values(table))
    t.ids = t.ids.map((ref) =>
      ref < 0 ? -1 : ref * 2 + Number(counts.get(String(ref))! > 1),
    );
  // Mojang renamed the grass plant in Java 1.20.3. Reuse only the
  // state-free mapping for releases whose registry still calls it grass.
  assert.equal(table.short_grass.schema.length, 0);
  table.grass = {
    ...table.short_grass,
    versions: Object.keys(versions)
      .map(Number)
      .filter(
        (n) =>
          n <= 3578 &&
          dictionaries.get(paths[versions[n]].blocks)?.get("grass")?.states
            .length === 0,
      ),
  };
  console.log({
    target,
    states: offset,
    palette: palette.length,
    missed,
    rejected: [...rejected].slice(0, 30),
  });
  assert.equal(
    missed,
    0,
    "Target state mismatch. Verify the pinned registry pair before shipping.",
  );
  mkdirSync("src/mappings", { recursive: true });
  writeFileSync(
    "src/mappings/versions.json",
    JSON.stringify(versions, null, 2) + "\n",
  );
  const data = gzipSync(strToU8(JSON.stringify({ palette, table })), {
    mtime: 0,
    level: 9,
  });
  writeFileSync(
    "src/mappings/" + target + ".txt",
    Buffer.from(data).toString("base64") + "\n",
  );
}
