# Voxelizer

Voxelizer converts Java Edition builds for Minecraft Bedrock in your browser. Choose [MCStructure](https://sagarchaulagai.github.io/voxelizer/) or [HoloPrint](https://sagarchaulagai.github.io/voxelizer/#holoprint) in the toolbar. Switch tools after loading a file to reuse the same schematic.

## Litematica to MCStructure

Convert Minecraft Java Edition schematics to Bedrock Edition structures. Choose a `.litematic` schematic, check its metadata and settings, then download a Bedrock `.mcstructure` file and a JSON report. Multiple files arrive as a ZIP with `manifest.json`.

## Litematica to HoloPrint

Choose a `.litematic`, set the hologram opacity and select **Build HoloPrint pack**. A second worker turns the merged Bedrock structure into a `.mcpack` using an [adaptation of HoloPrint v1.4.0](vendor/holoprint/NOTICE.md) by SuperLlama88888 and contributors. The adaptation is for noncommercial use under [CC BY-NC-SA 4.0](public/holoprint-license.txt). Pack generation fetches Bedrock resources from GitHub. Your build stays on the device.

## Run locally

Use Node.js 24 and npm. In the project directory run

```sh
npm install
npm run dev
```

Open the local URL shown by Vite. For a reproducible clean install use `npm ci`. The production commands are

```sh
npm run build
npm run preview
```

Serve the contents of `dist/` over HTTP or HTTPS. Opening index.html directly from disk can prevent module workers from loading. Use modern desktop browsers, Android Chrome or iOS Safari with BigInt, module workers and DecompressionStream.

## GitHub Pages

1. Push this project, including the lockfile and generated tables, to a GitHub repository on `main`.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions**. Enable Actions for the repository if needed.
3. Run **Build and deploy Voxelizer** from Actions or push to `main`. The workflow installs dependencies, runs lint, type checking, unit tests and browser tests against a production build, then uploads `dist/`. Deployment runs when Pages is enabled. See [the GitHub Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Relative Vite assets support `https://sagarchaulagai.github.io/voxelizer/` and custom domains. The workflow sets `VITE_REPOSITORY` to the actual repository URL. For a standalone build set this variable in `.env.local` if desired. The default link points to [Voxelizer on GitHub](https://github.com/sagarchaulagai/voxelizer). No credentials, API keys or runtime server are required.

## Supported inputs and targets

The parser accepts GZIP or plain Java big-endian NBT in Litematica formats 5, 6 and 7. It requires an explicit MinecraftDataVersion. The [data version list](src/mappings/versions.json) is authoritative.

| Bedrock target | Accepted Java releases | Validated base registry |
|---|---|---|
| 1.26.70 (default) | 1.20–1.20.6, 1.21, 1.21.1, 1.21.3–1.21.6, 1.21.8–1.21.11, 26.1–26.1.2, 26.2, 26.3 | 35,723 Java permutations, 17,832 distinct primary Bedrock entries |
| 1.26.20 | Same list through 26.1.2 | 29,873 Java permutations, 10,492 distinct primary Bedrock entries |

Data for Java 26.2 and 26.3 comes from a pinned [PrismarineJS contribution](https://github.com/PrismarineJS/minecraft-data/pull/1345). Other versions use mainline data. Java 26.1.1 (4788) and 26.1.2 (4790) share the [verified 26.1 block definitions](THIRD_PARTY_NOTICES.md#implementation-references). Reports retain the original release and data version.

Earlier releases share a mapping when property names match and their allowed values are a subset of the base registry. The converter still checks values against the source release. Older note blocks therefore retain their visual block even when later Java releases add instruments. Pitch and instrument playback are omitted. The grass plant in Java 1.20 through 1.20.2 maps to short_grass following [Mojang’s 1.20.3 rename](https://www.minecraft.net/en-us/article/minecraft-java-edition-1-20-3). Other incompatible or absent definitions are reported. Snapshots, unknown version numbers and unlisted releases are rejected. The counts describe validation against a target palette. They do not guarantee identical rendering or behavior.

## Using HoloPrint

1. Review the material list and warnings. Download the MCPack. You can also save the intermediate MCStructure and a JSON report.
2. Open the pack with Minecraft Bedrock and activate it in Settings → Global Resources. Place an armor stand to display the build. See the [HoloPrint wiki](https://holoprint-mc.github.io/wiki) for controls. Check server pack rules.
3. For separate regions, split structures or additional pack customization, export from MCStructure, unzip if necessary and load the files into [upstream HoloPrint](https://holoprint-mc.github.io/). Use the manifest offsets for alignment.

Voxelizer limits holograms to 50,000 input non-air blocks, 1,000,000 merged cells and 1,024 × 512 × 1,024 along X, Y and Z. Use a recent browser with OffscreenCanvas over HTTPS or localhost. Diagram rendering uses WebGL 2. The Bedrock target selects the intermediate block mapping. Pack resources use a single pinned Bedrock Samples revision.

The structure block UI and HoloPrint have different constraints. The converter warns above 64 × 257 × 64 using [Microsoft’s introductory guide](https://learn.microsoft.com/en-us/minecraft/creator/documents/structures/introductiontostructureblocks). A [separate tutorial](https://learn.microsoft.com/en-us/minecraft/creator/documents/structures/structureblockscommandtutorial) mentions 384 vertically. The warning is conservative and does not block larger exports. The inspected HoloPrint reader checks format, dimensions and origin, with no equivalent numeric cap in its initial validation. Device memory and downstream pack generation still matter.

## How conversion works

- A dedicated Web Worker reads the File, bounds GZIP output while streaming, checks NBT tree depth and lengths, and uses NBTify for Java tags. The UI receives metadata and progress events. Cancel terminates the worker and releases the current input.
- The decoder interprets signed longs as unsigned 64-bit BigInts. Each palette reference occupies `max(2, ceil(log2(palette length)))` consecutive bits, including across word boundaries. Source order is `x + z*width + y*width*depth`. Signed extents move the minimum by `min(0, signedSize + 1)` per axis. Storage always starts at the minimum.
- The mapper resolves unique Java states once per conversion. It ranks named properties in registry order and uses a validated Geyser target reference. Waterlogged blocks, seagrass, kelp and bubble columns get source water in layer two. Java water and lava also map as primary blocks.
- Merge and split process regions in ascending UTF-16 name order. Later regions overwrite earlier regions including air. Separate exports retain overlaps. Input volume, non-air and unique counts measure original region contents. Output counts measure surviving placed cells. Explicit air is a palette entry. Gaps use -1 on both layers.
- Split visits only grid cells intersecting a region. Default chunk size is 64 × 256 × 64, with configurable X, Y and Z. Offset zero is the combined minimum corner. Add each manifest offset to that minimum to recover its source position. Each output stores its own origin as [0, 0, 0].
- The format 1 writer emits uncompressed little-endian [MCStructure NBT](https://wiki.bedrock.dev/nbt/mcstructure) with two lists of integers, a deduplicated typed palette, block position data and an empty entity list. Output order is `z + y*depth + x*height*depth`. Individual palette versions come from Bedrock blockStates.json. The worker transfers the output buffer to the UI.

## Reports and limitations

An exact mapping is a verified one-to-one target permutation including the water layer, plus canonical air. Approximate means multiple Java states map to the same result, even when neighbor updates or bed color data may recover some details. Mapping coverage counts exact and approximate cells divided by all placed cells including air. Empty gaps are excluded.

Unknown identifiers and unsupported properties are separate report categories. The default replaces them with air. Choose stone, glass, dirt or a gold block instead, or abort. Strict mode also stops on approximate mappings, unhandled block entities, entities and scheduled ticks. A blocked conversion still offers a report. Output plans in blocked reports describe intended files.

This is a visual converter. Supported block entity output covers plain sign lines and bed dye colors. Sign styling, dynamic content, wax and interactions are omitted even in strict mode. Inventories, commands, mobs, scheduled updates, banners, custom entity data and other gameplay state are omitted. Affected block entities and gameplay lists are reported. Expect differences in connected geometry, fluid behavior, redstone and multipart builds at chunk boundaries. Server compatibility and in-game rendering require manual testing.

Limits include 32 MiB of input and expanded NBT, 48 nesting levels, 500,000 tags, 512 regions or outputs, 32,768 distinct states, 50,000 block entities and six million cells each for source and output. Total serialized structures are limited to 80 MiB. Memory-constrained phones may need smaller schematics. For sparse builds select individual regions or smaller chunks.

## Mapping maintenance

The checked-in tables are gzip-compressed, base64-encoded data embedded in the worker. No mapping service is contacted during conversion. See [third-party notices](THIRD_PARTY_NOTICES.md) for commits, licenses and references.

```sh
npm run update-mappings
npm run test
npm run build
```

The updater needs network access to GitHub. It pairs Geyser’s positional bedrock_mappings with contiguous Java state ranges and validates name, keys, values and NBT types against the chosen Bedrock palette. It fails on missing states or mismatched registry lengths. For upgrades, pin new source revisions in `scripts/update-mappings.ts`, verify their compatibility, update the target list and imports, review regenerated tables, and add fixtures for changed blocks.

To compare an optional local MinecraftMaps export without redistributing it, run `npm run check-bedrock-data -- path/to/bedrock_data.json`. The checker aligns Java property order and compares the resulting primary Bedrock identifier and states against 1.26.70. It treats booleans as byte flags. It does not validate secondary water, entity data, or the NBT format.

## Verification and contributions

```sh
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `CHROME_CHANNEL=chrome` to use installed Chrome instead. Vitest covers packed values, coordinates, mapping, version gating, strictness, entities, invalid input and serialization. The independent reader used by [HoloPrint](https://github.com/SuperLlama88888/holoprint) checks output. The browser suite uses a separately byte-encoded [golden fixture](tests/fixtures/garden.litematic) with signed size [-2, 2, -3] and packed word 0x4e39e4. It exercises desktop and mobile layouts, worker paths, downloads and error recovery under a repository subpath. Browser emulation does not establish support on physical devices.

Before release, load a small asymmetric structure, stairs, signs, beds, waterlogged slabs and a multi-part ZIP in HoloPrint and Bedrock. Compare positions with the source and verify the placement offsets. Include a minimal redistributable fixture and regression test with conversion changes. Run the checks above and document any mapping provenance changes.

Set `TEST_HOLOPRINT=1` when running `npm run test:e2e` to verify a full pack download with live Bedrock resources. The default suite tests tool switching and recovery from unavailable resources without contacting GitHub. To reproduce the vendored generator, check out [HoloPrint at the pinned revision](https://github.com/SuperLlama88888/holoprint/tree/6c22a674463126a676b6e7b9671312e89d38e3f5) in a clean directory and run `node scripts/vendor-holoprint.mjs path/to/checkout`. The normal build uses the checked-in engine and templates.

## Privacy and license

Input files and reports remain in the browser. No analytics, uploads or conversion APIs are used. Only the theme preference is saved locally. External links open separate sites. The JSON report includes source file and schematic metadata. Review it before sharing.

MCStructure uses only bundled resources. When you start a HoloPrint build, the browser requests metadata, translations, models and textures from [Mojang Bedrock Samples](https://github.com/Mojang/bedrock-samples/tree/8f675ac1018d3c170a8cc1027421275c7867ad2b) on raw.githubusercontent.com. Texture paths may reveal block types. Requests omit credentials and referrers. The resulting pack includes a compressed copy of the converted structure, including any sign text retained during conversion.

Voxelizer's original converter and site are [MIT licensed](LICENSE). The bundled HoloPrint adaptation and worker adapters are [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Preserve attribution, mark changes and share adaptations under the same terms. See [third-party notices](THIRD_PARTY_NOTICES.md) for details and separate Minecraft resource terms.
