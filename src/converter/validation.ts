import { MUtf8Decoder } from "mutf-8";
import { check, maxBytes } from "./types";
export async function inflate(bytes: Uint8Array<ArrayBuffer>) {
  if (bytes[0] === 10) return bytes;
  check(
    bytes[0] === 31 && bytes[1] === 139,
    "Expected a GZIP or Java NBT file.",
  );
  check(
    typeof DecompressionStream !== "undefined",
    "Use a current browser with GZIP decompression support.",
  );
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await stream.read().catch(() => {
      throw new Error("Corrupt or truncated GZIP file.");
    });
    if (done) break;
    length += value.byteLength;
    if (length > maxBytes) {
      void stream.cancel().catch(() => {});
      throw new Error("Decompressed NBT exceeds 32 MiB.");
    }
    parts.push(value);
  }
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// Check lengths and tree complexity before NBTify allocates arrays or descends into compounds.
export function preflight(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0,
    nodes = 0;
  function take(n: number) {
    const start = off;
    off += n;
    check(
      n >= 0 && off <= bytes.length,
      "Invalid NBT length or truncated file.",
    );
    return start;
  }
  const byte = () => bytes[take(1)];
  const count = () => {
    const n = view.getInt32(take(4));
    check(n >= 0, "Negative NBT array length.");
    return n;
  };
  function string() {
    const len = view.getUint16(take(2));
    return take(len);
  }
  const decoder = new MUtf8Decoder("mutf-8", { fatal: true });
  function visit(tag: number, depth: number) {
    check(
      depth <= 48 && ++nodes <= 500000,
      "NBT exceeds nesting or tag limits.",
    );
    if (tag >= 1 && tag <= 6) take([0, 1, 2, 4, 8, 4, 8][tag]);
    else if (tag === 8) string();
    else if (tag === 7 || tag === 11 || tag === 12)
      take(count() * (tag === 7 ? 1 : tag === 11 ? 4 : 8));
    else if (tag === 9) {
      const type = byte(),
        n = count();
      check(
        n <= 500000 - nodes && type <= 12 && (n === 0 || type > 0),
        "Invalid NBT list length or type.",
      );
      for (let i = 0; i < n; i++) visit(type, depth + 1);
    } else if (tag === 10) {
      const keys = new Set<string>();
      for (let id = byte(); id; id = byte()) {
        const start = string();
        const name = decoder.decode(bytes.subarray(start, off));
        check(
          !keys.has(name) && name !== "__proto__",
          "Duplicate or unsafe NBT key.",
        );
        keys.add(name);
        visit(id, depth + 1);
      }
    } else throw new Error("Unknown NBT tag.");
  }
  check(byte() === 10, "Expected a Java NBT compound.");
  string();
  visit(10, 0);
  check(off === bytes.length, "Unexpected bytes after NBT root.");
}
