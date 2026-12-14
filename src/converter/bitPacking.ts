import { check } from "./types";
// Litematica stores one continuous, least-significant-bit-first stream.
export function unpack(words: BigInt64Array, count: number, palette: number) {
  const bits = Math.max(2, Math.ceil(Math.log2(palette)));
  check(
    words.length === Math.ceil((count * bits) / 64),
    "Incorrect BlockStates length.",
  );
  const out = new Uint16Array(count),
    mask = (1n << BigInt(bits)) - 1n;
  let offset = 0,
    buffer = 0n,
    available = 0;
  for (let i = 0; i < count; i++) {
    if (available < bits) {
      buffer |= BigInt.asUintN(64, words[offset++]) << BigInt(available);
      available += 64;
    }
    const id = Number(buffer & mask);
    check(id < palette, "BlockStates index outside palette.");
    out[i] = id;
    buffer >>= BigInt(bits);
    available -= bits;
  }
  return out;
}
