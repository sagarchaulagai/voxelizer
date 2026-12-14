import { strToU8, zipSync } from "fflate";
import { basic, replacements, translate, type Status } from "./blockMapper";
import { bedColor, sign, tilePos, type Tile } from "./blockEntities";
import { bedIndex, contains, plan, raster } from "./regions";
import { serialize } from "./mcstructure";
import {
  check,
  supportsSource,
  targets,
  tooLarge,
  vector,
  type BedState,
  type JavaState,
  type Options,
  type Progress,
  type Schematic,
  type Vec,
} from "./types";
type Issue = {
  category: Status | "entity";
  source: JavaState;
  replacement: string | null;
  reason: string;
  count: number;
};
type Output = { name: string; offset: Vec; size: Vec; region?: string };
export function convert(
  s: Schematic,
  options: Options,
  fileName: string,
  progress: Progress = () => {},
) {
  const started = performance.now();
  const target = options.target;
  check(
    targets.includes(target) && supportsSource(target, s.info.dataVersion),
    "Choose Bedrock 1.26.70 for Java 26.2 and 26.3 schematics.",
  );
  const parts = plan(s, options);
  const base =
    fileName
      .replace(/\.litematic$/i, "")
      .replace(/[^\w-]+/g, "_")
      .slice(0, 75) || "structure";
  const zip = parts.length > 1;
  const files: Record<string, Uint8Array> = {},
    outputs: Output[] = [],
    issues: Issue[] = [],
    warnings: string[] = [];
  const counts = {
    exact: 0,
    approximate: 0,
    unsupported: 0,
    overlaps: 0,
    signs: 0,
    beds: 0,
    omittedTiles: 0,
  };
  const occurrences = new Uint32Array(s.states.length);
  const omitted = { ...s.omitted };
  const entityIssues = new Map<string, Issue>();
  function omission(id: string, reason: string, state?: JavaState) {
    counts.omittedTiles++;
    const source = state ?? { name: id, properties: {} };
    const key = JSON.stringify([id, reason, source]);
    const issue =
      entityIssues.get(key) ??
      ({
        category: "entity",
        source,
        reason: id + " — " + reason,
        replacement: null,
        count: 0,
      } as Issue);
    issue.count++;
    entityIssues.set(key, issue);
  }
  progress("Translating block palette");
  const replace = options.fallback === "replace" ? options.replacement : "air";
  check(replacements.includes(replace), "Select a valid replacement.");
  const fallback = basic(replace, target);
  const water = translate(
    { name: "minecraft:water", properties: { level: "0" } },
    s.info.dataVersion,
    fallback,
    target,
  );
  check(
    water.status === "exact" && water.block.name === "water",
    "Missing source water mapping.",
  );
  const translations = s.states.map((st) =>
    translate(st, s.info.dataVersion, fallback, target),
  );
  const colors = s.states.map((st) => bedColor(st.name));
  let bytes = 0,
    totalTiles = 0;
  let blocked = false;
  const stopped = () =>
    blocked ||
    (options.strict &&
      (counts.omittedTiles > 0 || Object.keys(omitted).length > 0));
  for (const [partIndex, part] of parts.entries()) {
    progress("Converting structure", partIndex + 1, parts.length);
    const { out: primary, overlaps } = raster(part);
    counts.overlaps += overlaps;
    const secondary = new Int32Array(primary.length).fill(-1);
    const palette: BedState[] = [],
      refs = new Map<BedState, number>();
    function add(b: BedState) {
      let n = refs.get(b);
      if (n === undefined) {
        n = palette.length;
        palette.push(b);
        refs.set(b, n);
      }
      return n;
    }
    const tiles = new Map<number, Tile>();
    for (const [ri, r] of part.regions.entries()) {
      for (const t of r.tiles) {
        const local = tilePos(t),
          id = typeof t.id === "string" ? t.id : "unknown";
        if (!local || !local.every((p, i) => p >= 0 && p < r.size[i])) {
          if (contains(part, r.min)) omission(id, "Invalid region coordinates");
          continue;
        }
        const world = vector((i) => local[i] + r.min[i]);
        if (!contains(part, world)) continue;
        const pos = vector((i) => world[i] - part.min[i]),
          index = bedIndex(pos, part.size);
        const source =
          s.states[
            r.palette[
              r.blocks[(local[1] * r.size[2] + local[2]) * r.size[0] + local[0]]
            ]
          ];
        if (part.regions.some((other, i) => i > ri && contains(other, world))) {
          omission(id, "Overwritten by a later region", source);
          continue;
        }
        if (!options.includeBlockEntities) {
          omission(id, "Block entities disabled", source);
          continue;
        }
        const block = translations[primary[index]].block.name;
        if (block === "bed" && id === "minecraft:bed") continue;
        const tile = block.endsWith("sign")
          ? sign(t, source.name, pos, s.info.dataVersion)
          : undefined;
        if (!tile || tiles.has(index)) {
          omission(id, "Unsupported or duplicate block entity", source);
          continue;
        }
        tiles.set(index, tile);
        counts.signs++;
      }
    }
    const [, h, d] = part.size;
    for (let i = 0; i < primary.length; i++) {
      const id = primary[i];
      if (id === -1) continue;
      occurrences[id]++;
      const t = translations[id];
      if (
        (options.strict && t.status !== "exact") ||
        (options.fallback === "abort" &&
          (t.status === "unsupported" || t.status === "properties"))
      )
        blocked = true;
      primary[i] = add(t.block);
      if (t.wet) secondary[i] = add(water.block);
      if (
        options.includeBlockEntities &&
        colors[id] >= 0 &&
        t.block.name === "bed"
      ) {
        check(++counts.beds <= 50000, "Too many bed block entities.");
        tiles.set(i, {
          id: "Bed",
          pos: [Math.floor(i / (h * d)), Math.floor(i / d) % h, i % d],
          color: colors[id],
        });
      }
    }
    totalTiles += tiles.size;
    check(totalTiles <= 50000, tooLarge);
    const name =
      base +
      (zip ? "_" + String(partIndex + 1).padStart(3, "0") : "") +
      ".mcstructure";
    outputs.push({
      name,
      size: part.size,
      offset: vector((i) => part.min[i] - s.info.min[i]),
      region: options.mode === "regions" ? part.regions[0].name : undefined,
    });
    if (!stopped()) {
      progress("Generating MCStructure", partIndex + 1, parts.length);
      const data = serialize(part.size, primary, secondary, palette, tiles);
      bytes += data.length;
      check(bytes <= 80 * 1024 ** 2, tooLarge);
      files[name] = data;
    }
  }
  for (const [id, t] of translations.entries()) {
    const count = occurrences[id];
    if (!count) continue;
    const unsupported = t.status === "unsupported" || t.status === "properties";
    counts[t.status === "properties" ? "unsupported" : t.status] += count;
    if (t.status !== "exact")
      issues.push({
        category: t.status,
        source: s.states[id],
        replacement:
          unsupported && (options.fallback === "abort" || options.strict)
            ? null
            : "minecraft:" + t.block.name,
        reason: t.reason,
        count,
      });
  }
  issues.push(...entityIssues.values());
  const aborted = stopped();
  if (counts.unsupported)
    warnings.push(
      counts.unsupported.toLocaleString() +
        " unsupported blocks " +
        (aborted
          ? "prevented export."
          : "replaced with " + replace.replace("_", " ") + "."),
    );
  if (counts.approximate)
    warnings.push(
      "Some states share a Bedrock permutation. Check shapes, colors and connections.",
    );
  if (counts.overlaps)
    warnings.push(
      counts.overlaps +
        " overlapping cells overwritten in region name order, including air.",
    );
  if (counts.omittedTiles)
    warnings.push(
      counts.omittedTiles +
        " block entities omitted. Inventories and commands are not converted.",
    );
  if (!options.includeBlockEntities)
    warnings.push(
      "Block entity output is off. Bed colors and sign text are omitted.",
    );
  if (counts.signs)
    warnings.push(
      "Signs retain plain text only. Styling, interactions, translations and wax are omitted.",
    );
  if (Object.keys(omitted).length)
    warnings.push(
      "Gameplay data omitted — " +
        Object.entries(omitted)
          .map(([k, n]) => k + " (" + n + ")")
          .join(", ") +
        ".",
    );
  if (outputs.some((o) => o.size[0] > 64 || o.size[2] > 64 || o.size[1] > 257))
    warnings.push(
      "Beyond conservative Bedrock structure block dimensions (64 × 257 × 64). Consider splitting. HoloPrint capacity depends on device memory.",
    );
  const total = counts.exact + counts.approximate + counts.unsupported;
  const manifest = {
    sourceMinimum: s.info.min,
    dimensions: s.info.size,
    files: outputs,
  };
  if (zip && !aborted) {
    progress("Packaging ZIP");
    files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  }
  const data = aborted
    ? undefined
    : zip
      ? zipSync(files, { level: 4, mtime: new Date(2000, 0, 1) })
      : files[outputs[0].name];
  const name = base + (zip ? ".zip" : ".mcstructure");
  const report = {
    source: fileName,
    info: s.info,
    target,
    options,
    counts,
    coverage: total ? (total - counts.unsupported) / total : 0,
    issues,
    omitted,
    warnings,
    manifest,
    aborted,
    durationMs: Math.round(performance.now() - started),
  };
  return { name, zip, data, report };
}
export type Result = ReturnType<typeof convert>;
