import { Int32 } from "nbtify";
import type { Compound, Vec } from "./types";
export type Tile = {
  id: "Sign" | "HangingSign" | "Bed";
  pos: Vec;
  front?: string;
  back?: string;
  color?: number;
};
const colors =
  "white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black".split(
    " ",
  );
export function bedColor(name: string) {
  return name.endsWith("_bed") ? colors.indexOf(name.slice(10, -4)) : -1;
}
export function tilePos(tile: Compound): Vec | undefined {
  const { x, y, z } = tile;
  if (x instanceof Int32 && y instanceof Int32 && z instanceof Int32)
    return [Number(x), Number(y), Number(z)];
}
function plain(x: unknown, depth = 0): string {
  if (depth > 16) return "";
  if (typeof x === "string") return x;
  if (Array.isArray(x)) return x.map((v) => plain(v, depth + 1)).join("");
  if (x && typeof x === "object") {
    const t = x as Compound;
    return (
      (typeof t.text === "string" ? t.text : "") + plain(t.extra, depth + 1)
    );
  }
  return "";
}
function side(value: unknown, version: number) {
  const lines = (value as Compound | undefined)?.messages;
  if (!Array.isArray(lines)) return "";
  return lines
    .slice(0, 4)
    .map((line: unknown) => {
      if (version < 4325 && typeof line === "string") {
        try {
          return plain(JSON.parse(line));
        } catch {
          return line;
        }
      }
      return plain(line);
    })
    .join("\n")
    .trimEnd()
    .slice(0, 4096);
}
export function sign(
  tile: Compound,
  block: string,
  pos: Vec,
  version: number,
): Tile | undefined {
  const hanging = tile.id === "minecraft:hanging_sign";
  if (
    (!hanging && tile.id !== "minecraft:sign") ||
    !block.endsWith("_sign") ||
    (!tile.front_text && !tile.back_text)
  )
    return;
  return {
    id: hanging ? "HangingSign" : "Sign",
    pos,
    front: side(tile.front_text, version),
    back: side(tile.back_text, version),
  };
}
