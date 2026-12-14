import { gunzipSync, strFromU8 } from "fflate";
import older from "../mappings/1.26.20.txt?raw";
import newer from "../mappings/1.26.70.txt?raw";
import { targets, type Target } from "./types";
import { check, type BedState, type JavaState } from "./types";
type Entry = {
  schema: [string, string[]][];
  versions: number[];
  ids: number[];
  limits?: Record<number, Record<string, string[]>>;
};
type Registry = { table: Record<string, Entry>; palette: BedState[] };
const cache = new Map<Target, Registry>();
function registry(target: Target) {
  const encoded = target === "1.26.20" ? older : newer;
  if (!cache.has(target))
    cache.set(
      target,
      JSON.parse(
        strFromU8(
          gunzipSync(Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0))),
        ),
      ) as Registry,
    );
  return cache.get(target)!;
}
export type Status = "exact" | "approximate" | "unsupported" | "properties";
export type Translation = {
  block: BedState;
  wet: boolean;
  status: Status;
  reason: string;
};
export const replacements = ["air", "stone", "glass", "dirt", "gold_block"];
export function basic(name: string, target: Target = targets[0]) {
  const result = registry(target).palette.find(
    (b) => b.name === name && Object.keys(b.states).length === 0,
  );
  check(result, "Invalid replacement block.");
  return result;
}
export function translate(
  state: JavaState,
  version: number,
  fallback: BedState,
  target: Target = targets[0],
): Translation {
  const { table, palette } = registry(target);
  const name = state.name.slice(10);
  const invalid = (
    reason: string,
    status: Status = "unsupported",
  ): Translation => ({ block: fallback, wet: false, status, reason });
  if (!state.name.startsWith("minecraft:") || !Object.hasOwn(table, name))
    return invalid("No verified vanilla mapping");
  const entry = table[name];
  if (!entry.versions.includes(version))
    return invalid(
      "Identifier or property schema not verified for this release",
      "properties",
    );
  let rank = 0;
  for (const [key, values] of entry.schema) {
    const i = values.indexOf(state.properties[key]);
    const allowed = entry.limits?.[version]?.[key];
    if (i < 0 || (allowed && !allowed.includes(state.properties[key])))
      return invalid("Missing or unsupported property " + key, "properties");
    rank = rank * values.length + i;
  }
  if (Object.keys(state.properties).length !== entry.schema.length)
    return invalid(
      "Additional properties outside the Java schema",
      "properties",
    );
  // Lower bits encode a many-to-one mapping and the secondary water layer.
  const ref = entry.ids[rank];
  if (ref < 0) return invalid("Target permutation failed palette validation");
  const approximate = !!(ref & 1) && name !== "air";
  return {
    block: palette[ref >> 2],
    wet: !!(ref & 2),
    status: approximate ? "approximate" : "exact",
    reason: approximate
      ? "Multiple Java states share this Bedrock permutation. Some properties may be lost."
      : "",
  };
}
