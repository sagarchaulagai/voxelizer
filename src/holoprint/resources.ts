// HoloPrint worker adapter, CC BY-NC-SA 4.0. See vendor/holoprint/NOTICE.md.
import { unzipSync } from "fflate";
import template from "../../vendor/holoprint/template.zip?url&inline";

const assets = unzipSync(
  Uint8Array.from(atob(template.split(",")[1]), (c) => c.charCodeAt(0)),
);
export async function localAsset(path: string) {
  const data = assets[path];
  if (!data) throw new Error("Missing HoloPrint template file " + path);
  return new Response(data.slice(), {
    headers: {
      "Content-Type": path.endsWith(".png") ? "image/png" : "text/plain",
    },
  });
}

export function stage(stage: string) {
  self.postMessage({ stage });
}
export const warnings = new Set<string>();
export function warning(message: unknown) {
  if (warnings.size < 20) warnings.add(String(message).slice(0, 350));
}

// One pack per worker. Only request static sample files at this revision.
const root =
  "https://raw.githubusercontent.com/Mojang/bedrock-samples/8f675ac1018d3c170a8cc1027421275c7867ad2b/";
const queue: (() => void)[] = [];
let active = 0;
async function load(path: string): Promise<Response> {
  if (
    !/^(resource_pack|metadata)\/[\w./ -]+\.(json|lang|png|tga)$/.test(path) ||
    path.includes("..")
  )
    throw new Error("Invalid Bedrock resource path.");
  if (active >= 10) await new Promise<void>((resolve) => queue.push(resolve));
  else active++;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(root + path, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "force-cache",
          signal: AbortSignal.timeout(25000),
        });
        if (
          response.ok ||
          (response.status === 404 && /\.(png|tga)$/.test(path))
        )
          return response;
      } catch {
        /* Retry a transient connection failure once. */
      }
    }
    throw new Error(
      "Could not load Bedrock resources from GitHub. Check your connection and try again. Missing file — " +
        path,
    );
  } finally {
    const next = queue.shift();
    if (next) next();
    else active--;
  }
}

export const fetchers = { vanillaData: load };
export class ResourcePackStack {
  readonly hasResourcePacks = false;
  fetchResource(path: string) {
    return load("resource_pack/" + path);
  }
}
