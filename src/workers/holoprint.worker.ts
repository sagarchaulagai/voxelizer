// HoloPrint worker adapter, CC BY-NC-SA 4.0. See vendor/holoprint/NOTICE.md.
import { configure } from "@zip.js/zip.js";
import { makePack } from "../../vendor/holoprint/HoloPrint.js";
import { warnings } from "../holoprint/resources";

export type PackOptions = { opacity: number; animate: boolean };
export type PackResult = Awaited<ReturnType<typeof makePack>>;
export type PackReply =
  | { stage: string }
  | { error: string }
  | (PackResult & { warnings: string[]; durationMs: number });
configure({ useWebWorkers: false });
function fail(error: unknown) {
  self.postMessage({
    error:
      error instanceof Error
        ? error.message
        : "Could not generate this hologram.",
  });
}
// Upstream preloads several resource groups concurrently.
self.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  fail(event.reason);
});
self.onmessage = async ({
  data,
}: MessageEvent<{ file: File; options: PackOptions }>) => {
  try {
    const start = performance.now();
    if (
      typeof OffscreenCanvas === "undefined" ||
      !self.createImageBitmap ||
      !crypto.randomUUID
    )
      throw new Error(
        "HoloPrint requires a recent browser with OffscreenCanvas and a secure connection.",
      );
    const { file, options } = data;
    const result = await makePack(file, {
      PACK_NAME: file.name.replace(/\.mcstructure$/i, ""),
      OPACITY: options.opacity,
      SPAWN_ANIMATION_ENABLED: options.animate,
      COMPRESSION_LEVEL: 5,
    });
    self.postMessage({
      ...result,
      warnings: [...warnings],
      durationMs: Math.round(performance.now() - start),
    });
  } catch (e) {
    fail(e);
  }
};
