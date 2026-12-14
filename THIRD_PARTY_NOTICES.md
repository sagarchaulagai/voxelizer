# Third-party notices

## Bundled datasets

The generated tables in `src/mappings` use these pinned sources.

| Data | Revision and license |
|---|---|
| GeyserMC `blocks.nbt`, Java 26.3 to Bedrock 1.26.70 | [03224e6f18805cfccff3bea37770320cb62193d2](https://github.com/GeyserMC/mappings/tree/03224e6f18805cfccff3bea37770320cb62193d2), MIT |
| GeyserMC `blocks.nbt`, Java 26.1 to Bedrock 1.26.20 | [021e45045e00bb65d73477c01052276caf9bf92a](https://github.com/GeyserMC/mappings/tree/021e45045e00bb65d73477c01052276caf9bf92a), MIT |
| PrismarineJS minecraft-data contributors, Java registry files for supported releases through 26.1, dataPaths, protocolVersions, Bedrock 1.26.20 and 1.26.70 blockStates | [f389277c216ea12241899bc2229f24ad891ca425](https://github.com/PrismarineJS/minecraft-data/tree/f389277c216ea12241899bc2229f24ad891ca425), [MIT per README](https://github.com/PrismarineJS/minecraft-data/blob/f389277c216ea12241899bc2229f24ad891ca425/README.md#license) |
| PrismarineJS minecraft-data contributors, Java 26.2 and 26.3 blocks.json | [312f3cada17a7d9e2e1a1834fe26f17296163096](https://github.com/PrismarineJS/minecraft-data/tree/312f3cada17a7d9e2e1a1834fe26f17296163096), [PR 1345](https://github.com/PrismarineJS/minecraft-data/pull/1345), [MIT per README](https://github.com/PrismarineJS/minecraft-data/blob/312f3cada17a7d9e2e1a1834fe26f17296163096/README.md#license) |

The 26.2 and 26.3 Java registry files come from a proposed upstream change. Their provenance is distinct from the main branch. The optional local MinecraftMaps JSON comparison file is excluded from source control and distribution. Its license and exact Bedrock version are unspecified.

[Bundled licenses](public/licenses.txt) includes the Geyser notice, MIT terms, React, React DOM, Scheduler, Lucide/Feather, Tailwind CSS, fflate, NBTify, mutf-8, Inter and Space Grotesk. The fonts are distributed under SIL OFL 1.1. Test and tool dependencies are listed in the lockfile with their own licenses.

## HoloPrint

The direct pack generator uses [HoloPrint v1.4.0 by SuperLlama88888 and contributors](https://github.com/SuperLlama88888/holoprint/tree/6c22a674463126a676b6e7b9671312e89d38e3f5). The adapted engine in `vendor/holoprint`, the worker in `src/workers/holoprint.worker.ts` and `src/holoprint` use [CC BY-NC-SA 4.0](public/holoprint-license.txt). See the [notice and change summary](vendor/holoprint/NOTICE.md). Generated packs include these notices. Bundled dependency licenses for zip.js, mcbe-block-upgrader, nbtify-readonly-typeless, potpack, strip-json-comments and tga-js appear in [licenses.txt](public/licenses.txt).

HoloPrint requests [Bedrock Samples](https://github.com/Mojang/bedrock-samples/tree/8f675ac1018d3c170a8cc1027421275c7867ad2b) during generation. [Mojang's terms](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/LICENSE.md) apply separately to those resources. Users retain their rights to their own builds.

## Implementation references

- The mcmeta block state summaries for [26.1](https://github.com/misode/mcmeta/blob/e7068326fb23dcdff9fff17c7eabcd59f46e7460/blocks/data.json), [26.1.1](https://github.com/misode/mcmeta/blob/9ffdce1f63287433ff96f27a11d5d58599d2e0b3/blocks/data.json) and [26.1.2](https://github.com/misode/mcmeta/blob/805b8ac25af336a444125f325c33b768af0c8bb3/blocks/data.json) were byte-identical. The corresponding block ID lists ([26.1](https://github.com/misode/mcmeta/blob/61e438d29bd0df39de73ef018e7a08030e27bb14/block/data.json), [26.1.1](https://github.com/misode/mcmeta/blob/6c64bbd4d9f35d167ca3ee05d515121043921aa4/block/data.json), [26.1.2](https://github.com/misode/mcmeta/blob/66aea3ad4de5a4b78d2809bea3c5e00b20ceac73/block/data.json)) also matched. This comparison validates reuse of Prismarine’s Java 26.1 registry. No mcmeta files are bundled.

- [Litematica 1.21.1](https://github.com/maruohon/litematica/tree/dc426db5b2ff93cc56790287d203d03944facf5d) and [26.3](https://github.com/sakura-ryoko/litematica/tree/268e6fe48923fa9e71cdb00e5568ff66eb879045) for packed arrays, region coordinates and file layout.
- [Geyser BlockRegistryPopulator](https://github.com/GeyserMC/Geyser/blob/fcf0915c0d9322d71f2c2dcfab168366583132b0/core/src/main/java/org/geysermc/geyser/registry/populator/BlockRegistryPopulator.java) for runtime IDs, identifier defaults and water.
- [Bedrock Wiki](https://wiki.bedrock.dev/nbt/mcstructure) and [HoloPrint Mcstructure.js](https://github.com/SuperLlama88888/holoprint/blob/6c22a674463126a676b6e7b9671312e89d38e3f5/src/structure/Mcstructure.js) for v1 NBT layout and indexing. Tests and HoloPrint use the MIT-licensed `nbtify-readonly-typeless` 1.1.2 package.
- [je2be-core](https://github.com/kbinani/je2be-core/blob/8dfc4de1ba5c7f72e804abea8663380c0dbd5680/src/java-tile-entity.cpp) for Bedrock sign and bed field names and types. The application implements its own limited visual translation.
- [NBTify](https://github.com/Offroaders123/NBTify) and [Prismarine NBT](https://github.com/PrismarineJS/prismarine-nbt) were evaluated for browser use. Only NBTify is in the worker.

Minecraft is a trademark of Mojang and Microsoft. This independent utility is unaffiliated with Mojang, Microsoft, GeyserMC and HoloPrint.
