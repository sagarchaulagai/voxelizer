// Optional local comparison. No part of the reference file is bundled.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { BedState } from "../src/converter/types.ts";
type Row = { p?: string[]; v?: string[][]; m: [number, number][] };
type Ref = {
  blocks: Record<string, Row>;
  blockIds: string[];
  blockStates: Record<string, unknown>[];
};
type Registry = {
  palette: BedState[];
  table: Record<string, { schema: [string, string[]][]; ids: number[] }>;
};
const ref: Ref = JSON.parse(
  readFileSync(process.argv[2] ?? "bedrock_data.json", "utf8"),
);
const data: Registry = JSON.parse(
  gunzipSync(
    Buffer.from(readFileSync("src/mappings/1.26.70.txt", "utf8"), "base64"),
  ).toString(),
);
let count = 0,
  matching = 0;
const differences: Record<string, number> = {};
for (const [name, row] of Object.entries(ref.blocks)) {
  const group = data.table[name];
  for (const [i, [id, si]] of row.m.entries()) {
    count++;
    const props = new Map<string, string>();
    let rank = i;
    for (let k = (row.p ?? []).length - 1; k >= 0; k--) {
      const values = row.v![k];
      props.set(row.p![k], values[rank % values.length]);
      rank = Math.floor(rank / values.length);
    }
    let index = 0;
    for (const [key, values] of group?.schema ?? []) {
      const pos = values.indexOf(props.get(key) ?? "");
      if (pos < 0) {
        index = -1;
        break;
      }
      index = index * values.length + pos;
    }
    const expected = group && data.palette[group.ids[index] >> 2];
    const states = ref.blockStates[si];
    if (
      expected &&
      group.schema.length === props.size &&
      expected.name === ref.blockIds[id] &&
      Object.keys(expected.states).length === Object.keys(states).length &&
      Object.entries(expected.states).every(
        ([k, v]) =>
          states[k] === (v.type === "byte" ? Boolean(v.value) : v.value),
      )
    )
      matching++;
    else differences[name] = (differences[name] ?? 0) + 1;
  }
}
console.log({
  blocks: Object.keys(ref.blocks).length,
  count,
  matching,
  differences,
});
