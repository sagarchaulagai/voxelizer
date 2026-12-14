// Recreate the browser worker edition from a clean upstream v1.4.0 checkout.
// The adapted distribution is CC BY-NC-SA 4.0. See vendor/holoprint/NOTICE.md.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
const revision = "6c22a674463126a676b6e7b9671312e89d38e3f5";
const cwd = process.argv[2] || ".research/holoprint";
const git = (...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
assert.equal(git("rev-parse", "HEAD"), revision);
assert.equal(git("status", "--porcelain"), "", "Use a clean checkout");
const root = "vendor/holoprint";
const read = (file) =>
  fs.readFileSync(path.join(cwd, "src", file), "utf8").replaceAll("\r\n", "\n");
function write(file, data) {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
}
const license = fs
  .readFileSync(path.join(cwd, "LICENSE"), "utf8")
  .replaceAll("\r\n", "\n");
fs.writeFileSync("public/holoprint-license.txt", license);
const resources = {};
for (const name of git(
  "ls-files",
  "src/data/*.json",
  "src/packTemplate",
  "src/translations/*.json",
).split("\n")) {
  const file = name.slice(4);
  if (
    file.includes("/schemas/") ||
    file === "data/itemIcons.json" ||
    file === "translations/languages.json"
  )
    continue;
  resources[file] = file.endsWith(".png")
    ? fs.readFileSync(path.join(cwd, name))
    : strToU8(read(file));
}
resources["packTemplate/HoloPrint-LICENSE.txt"] = strToU8(license);
resources["packTemplate/HoloPrint-NOTICE.txt"] = strToU8(
  fs.readFileSync(root + "/NOTICE.md", "utf8").replaceAll("\r\n", "\n"),
);
write(
  "template.zip",
  zipSync(resources, { level: 9, mtime: new Date(2000, 0, 1) }),
);

// The upstream compiler reads Function.toString(). Preserve the exact MoLang
// source as strings so JS minification cannot rename variables or fold branches.
const script = read("entityScripts.molang.js");
const actions = JSON.parse(
  script.match(/const ACTIONS = createNumericEnum\((\[.+?\])\)/)[1],
);
const functions = Object.fromEntries(
  [...script.matchAll(/^function (\w+)\(\) \{[\s\S]*?^\}/gm)].map(
    ([code, name]) => [name, code],
  ),
);
assert.equal(Object.keys(functions).length, 7);
write(
  "entityScripts.json",
  JSON.stringify(
    {
      ACTIONS: Object.fromEntries(actions.map((key, i) => [key, i])),
      ...functions,
    },
    null,
    2,
  ) + "\n",
);
const modules = [
  "BlockGeoMaker",
  "EntityGeoMaker",
  "EntityManager",
  "HoloPrint",
  "MaterialList",
  "PackBuilder",
  "PolyMeshMaker",
  "SpawnAnimationMaker",
  "StructureDiagramMaker",
  "TextureAtlas",
  "WebGL2QuadRenderer",
  "structure/Mcstructure",
  "structure/structureHelpers",
  "utils",
  ...[
    "arrays",
    "containers",
    "conversions",
    "coordinates",
    "files",
    "images",
    "math",
    "meta",
    "misc",
    "molang",
    "objects",
    "strings",
    "translations",
    "vec2",
    "vec3",
  ].map((x) => "utils/" + x),
];
for (const shader of ["vertex", "fragment"]) {
  const name = "WebGL2QuadRendererShader." + shader + ".glsl";
  write(name, read(name).trimEnd() + "\n");
}
for (const name of modules) {
  let s = read(name + ".js");
  if (name === "PolyMeshMaker") s = s.replace("in window", "in globalThis");
  if (name === "HoloPrint") {
    s = s
      .replace(
        /^import .* from "\.\/(?:PreviewRenderer|ResourcePackStack|fetchers)\.js";\n/gm,
        "",
      )
      .replace(
        'import { BlobReader, ZipReader } from "@zip.js/zip.js";',
        'import { localAsset, fetchers, ResourcePackStack, stage } from "../../src/holoprint/resources.ts";',
      )
      .replace("entityScripts.molang.js", "entityScripts.json")
      .replace('const VERSION = "dev";', 'const VERSION = "v1.4.0";')
      .replace(", onEvent,", ",")
      .replace(", zipJsFileEntryToBlob", "")
      .replace(
        /if\(previewCont\) \{[\s\S]*?export function getDefaultPackName/,
        "return { pack, materials: exportedMaterialListEnglish };\n}\n\nexport function getDefaultPackName",
      )
      .replace(
        "RETEXTURE_CONTROL_ITEMS: true",
        "RETEXTURE_CONTROL_ITEMS: false",
      )
      .replace("RENAME_CONTROL_ITEMS: true", "RENAME_CONTROL_ITEMS: false")
      .replace(
        "let packBuilder = new PackBuilder(fetchPackTemplateFile, getResponseContents);",
        'let packBuilder = new PackBuilder(fetchPackTemplateFile, getResponseContents);\n\tpackBuilder.addPackTemplateFiles("HoloPrint-NOTICE.txt","HoloPrint-LICENSE.txt");',
      )
      .replace('case "lang":', 'case "txt": case "lang":')
      .replace(
        "let defaultTextureIndex = max(textureBlobs.length - 3, 0);",
        "let defaultTextureIndex = Math.min(textureBlobs.length - 1, Math.max(0,Math.round(config.OPACITY * 10) - 4));",
      )
      .replace(
        "let structures = await",
        'stage("Reading Bedrock structure");\n\tlet structures = await',
      )
      .replace(
        "let blockPalette = mergeStructurePalettes(structures);",
        '$&\n\tif (!blockPalette.length) throw new Error("No visible blocks remain after conversion.");',
      )
      .replace(
        "let resourcesPromise =",
        'stage("Loading Bedrock resources");\n\tlet resourcesPromise =',
      )
      .replace(
        "await textureAtlas.makeAtlas",
        'stage("Building texture atlas");\n\tawait textureAtlas.makeAtlas',
      )
      .replace(
        "let structureDiagramsAndIndices =",
        'stage("Rendering layer diagrams");\n\tlet structureDiagramsAndIndices =',
      )
      .replace(
        "let pack = await packBuilder.export",
        'stage("Packaging resource pack");\n\tlet pack = await packBuilder.export',
      )
      .replace(
        'manifest["header"]["name"] = packName;',
        'manifest["header"]["name"] = packName;\n\tmanifest.metadata.generated_with.voxelizer = ["1.0.0"];',
      )
      .replaceAll("fetch(", "localAsset(");
  }
  if (name === "utils/translations")
    s =
      'import {localAsset} from "../../../src/holoprint/resources.ts";\n' +
      s.replace("fetch(", "localAsset(");
  if (name === "utils")
    s = s.replace(/^export .*\/(dom|fileInputs).js";\n/gm, "");
  if (name === "utils/conversions")
    s = s
      .replace('import { onEvent } from "./dom.js";', "")
      .replace(
        /if\(val instanceof Blob\) \{[\s\S]*?\} else if\(val instanceof Response\)/,
        "if(val instanceof Blob) return createImageBitmap(val);\n\tif(val instanceof Response)",
      );
  if (name === "utils/files")
    s = s
      .replace(/^import .*zip.js";/, "")
      .replace(
        /\/\*\*\n \* @param \{File\} file\n \* @param \{String\} \[filename\][\s\S]*?\n\}\n/,
        "",
      )
      .split("/**\n * @param {FileEntry}")[0];
  if (name === "TextureAtlas")
    s = s
      .replace('import ResourcePackStack from "./ResourcePackStack.js";', "")
      .replace(
        "tgaLoader.getImageData()",
        "tgaLoader.getImageData(new ImageData(tgaLoader.header.width, tgaLoader.header.height))",
      );
  if (name === "WebGL2QuadRenderer")
    s = s.replaceAll('.glsl" with { type: "text" }', '.glsl?raw"');
  // Keep diagnostics visible in the conversion report. Never dump schematic data.
  s = s
    .replaceAll("HTMLImageElement", "ImageBitmap")
    .replace(/^\s*console\.(log|info|debug)\(.*\);.*$/gm, "");
  if (/console\.(warn|error)\(/.test(s)) {
    const from = name.includes("/") ? "../../../" : "../../";
    s =
      'import { warning } from "' +
      from +
      'src/holoprint/resources.ts";\n' +
      s.replace(/console\.(warn|error)\(/g, "warning(");
  }
  s = s.replace(/[ \t]+$/gm, "").trim();
  write(
    name + ".js",
    "// Adapted from HoloPrint v1.4.0, SuperLlama88888 and contributors. CC BY-NC-SA 4.0. See NOTICE.md.\n" +
      s +
      "\n",
  );
}
