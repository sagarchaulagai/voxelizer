import { check, tooLarge, type BedState, type Vec } from "./types";
import type { Tile } from "./blockEntities";
// Version 1 uses TAG_List<Int>, not TAG_Int_Array. Write directly to a
// contiguous buffer so that millions of NBT integers never become JS objects.
class Writer {
  data: Uint8Array<ArrayBuffer>;
  view: DataView;
  cursor = 0;
  encoder = new TextEncoder();
  constructor(capacity: number) {
    this.data = new Uint8Array(capacity);
    this.view = new DataView(this.data.buffer);
  }
  reserve(n: number) {
    const start = this.cursor;
    this.cursor += n;
    check(this.cursor <= 80 * 1024 ** 2, tooLarge);
    if (this.cursor > this.data.length) {
      const next = new Uint8Array(
        this.cursor + Math.max(4096, this.data.length >> 3),
      );
      next.set(this.data);
      this.data = next;
      this.view = new DataView(next.buffer);
    }
    return start;
  }
  byte(n: number) {
    const p = this.reserve(1);
    this.data[p] = n;
  }
  int(n: number) {
    const p = this.reserve(4);
    this.view.setInt32(p, n, true);
  }
  text(value: string) {
    const bytes = this.encoder.encode(value);
    check(bytes.length <= 65535, "NBT string is too long.");
    const p = this.reserve(2 + bytes.length);
    this.view.setUint16(p, bytes.length, true);
    this.data.set(bytes, p + 2);
  }
  tag(type: number, name: string) {
    this.byte(type);
    this.text(name);
  }
  value(name: string, value: number | string, byte = false) {
    if (typeof value === "string") {
      this.tag(8, name);
      this.text(value);
    } else if (byte) {
      this.tag(1, name);
      this.byte(value);
    } else {
      this.tag(3, name);
      this.int(value);
    }
  }
  list(type: number, n: number) {
    this.byte(type);
    this.int(n);
  }
  vec(name: string, v: Vec) {
    this.tag(9, name);
    this.list(3, 3);
    for (const n of v) this.int(n);
  }
  layer(ids: Int32Array) {
    this.list(3, ids.length);
    const pos = this.reserve(ids.byteLength);
    for (let i = 0; i < ids.length; i++)
      this.view.setInt32(pos + 4 * i, ids[i], true);
  }
  tile(index: number, t: Tile) {
    this.tag(10, String(index));
    this.tag(10, "block_entity_data");
    this.value("id", t.id);
    this.value("isMovable", 1, true);
    t.pos.forEach((n, i) => this.value("xyz"[i], n));
    if (t.id === "Bed") this.value("color", t.color!, true);
    else {
      this.value("IsWaxed", 0, true);
      for (const front of [true, false]) {
        this.tag(10, front ? "FrontText" : "BackText");
        this.value("Text", (front ? t.front : t.back) ?? "");
        this.value("SignTextColor", -16777216);
        this.value("TextOwner", "");
        this.value("FilteredText", "");
        for (const k of [
          "HideGlowOutline",
          "IgnoreLighting",
          "PersistFormatting",
        ])
          this.value(k, 0, true);
        this.byte(0);
      }
    }
    this.byte(0);
    this.byte(0);
  }
}
export function serialize(
  size: Vec,
  primary: Int32Array,
  secondary: Int32Array,
  palette: BedState[],
  tiles: Map<number, Tile>,
) {
  const w = new Writer(
    512 + primary.byteLength * 2 + palette.length * 96 + tiles.size * 96,
  );
  w.tag(10, "");
  w.value("format_version", 1);
  w.vec("size", size);
  w.vec("structure_world_origin", [0, 0, 0]);
  w.tag(10, "structure");
  w.tag(9, "block_indices");
  w.list(9, 2);
  w.layer(primary);
  w.layer(secondary);
  w.tag(9, "entities");
  w.list(10, 0);
  w.tag(10, "palette");
  w.tag(10, "default");
  w.tag(9, "block_palette");
  w.list(10, palette.length);
  for (const b of palette) {
    w.value("name", "minecraft:" + b.name);
    w.value("version", b.version);
    w.tag(10, "states");
    for (const [key, v] of Object.entries(b.states))
      w.value(key, v.value, v.type === "byte");
    w.byte(0);
    w.byte(0);
  }
  w.tag(10, "block_position_data");
  for (const [index, t] of tiles) w.tile(index, t);
  for (let i = 0; i < 5; i++) w.byte(0);
  return w.data.subarray(0, w.cursor);
}
