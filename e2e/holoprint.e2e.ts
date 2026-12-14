import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync, gunzipSync, strFromU8 } from "fflate";

const fixture = "tests/fixtures/garden.litematic";
const resources = "https://raw.githubusercontent.com/Mojang/bedrock-samples/";

test("switch tools with the same file and recover if GitHub is unavailable", async ({
  page,
  context,
}, testInfo) => {
  const requested: string[] = [];
  await context.route(resources + "**", (route) => {
    requested.push(route.request().method());
    return route.abort();
  });
  await page.goto("./");
  await page.locator("input[type=file]").setInputFiles(fixture);
  await expect(page.getByText("Convert to MCStructure")).toBeEnabled();
  await page.getByLabel("Region export").selectOption("split");
  await page.getByLabel("Chunk X").fill("1");
  await page.getByRole("link", { name: "HoloPrint", exact: true }).click();
  await expect(page).toHaveTitle("Litematica to HoloPrint | Voxelizer");
  await expect(page.getByText("garden.litematic")).toBeVisible();
  await expect(page.getByLabel("Region export")).toHaveCount(0);
  await expect(page.getByLabel("Hologram opacity")).toHaveValue("0.8");
  expect(requested).toEqual([]);
  await page.getByText("Build HoloPrint pack").click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not load Bedrock resources",
    { timeout: 12000 },
  );
  expect([...new Set(requested)]).toEqual(["GET"]);
  await page.goBack();
  await expect(page.getByLabel("Region export")).toHaveValue("split");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByText("Convert to MCStructure").click();
  await expect(page.getByText("Download ZIP")).toBeVisible();
  await page.getByRole("link", { name: "HoloPrint", exact: true }).click();
  await expect(page.getByText("Build HoloPrint pack")).toBeEnabled();
  await expect(page.getByText("Download ZIP")).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("hologram.png"),
    fullPage: true,
  });
});

if (process.env.TEST_HOLOPRINT === "1") {
  test("build an importable HoloPrint resource archive with live Bedrock resources", async ({
    page,
    context,
  }) => {
    test.setTimeout(120000);
    const unexpected: string[] = [];
    context.on("request", (req) => {
      if (req.url().startsWith("http://127.0.0.1:4281/")) return;
      if (
        !req.url().startsWith(resources) ||
        req.method() !== "GET" ||
        req.postData() ||
        new URL(req.url()).search
      )
        unexpected.push(req.url());
    });
    await page.goto("./#holoprint");
    await page.locator("input[type=file]").setInputFiles(fixture);
    await page.getByLabel("Hologram opacity").selectOption("0.6");
    await page.getByText("Advanced").click();
    await page.getByLabel("Animate the hologram").uncheck();
    await page.getByText("Build HoloPrint pack").click();
    await expect(page.getByText("Download MCPack")).toBeVisible({
      timeout: 95000,
    });
    async function download(label: string) {
      const event = page.waitForEvent("download");
      await page.getByText(label).click();
      return readFile(await (await event).path());
    }
    const zip = unzipSync(await download("Download MCPack"));
    const read = (key: string) => strFromU8(zip[key]);
    expect(JSON.parse(read("manifest.json"))).toMatchObject({
      header: { name: "garden" },
      modules: [{ type: "resources" }],
      metadata: { generated_with: { holoprint: ["1.4.0"] } },
    });
    expect(read("HoloPrint-NOTICE.txt")).toContain("SuperLlama88888");
    expect(read("HoloPrint-LICENSE.txt")).toContain(
      "Attribution-NonCommercial-ShareAlike",
    );
    const entity = read("subpacks/default/entity/armor_stand.entity.json");
    expect(entity).toContain("v.hologram.texture_index=2");
    expect(entity).not.toMatch(/undefined|NaN|\$\[/);
    const animations = JSON.parse(
      read("animations/holoprint.hologram.animation.json"),
    ).animations;
    expect(animations["animation.holoprint.hologram.spawn"]).toEqual({});
    expect(read("models/entity/holoprint.hologram.geo.json")).toContain(
      '"poly_mesh"',
    );
    expect([
      ...zip["textures/holoprint/entity/hologram_opacity_0.6.png"].slice(0, 4),
    ]).toEqual([137, 80, 78, 71]);
    expect(Buffer.from(gunzipSync(zip[".mcstructure.gzip"]))).toEqual(
      await download("Download MCStructure"),
    );
    const report = JSON.parse((await download("Download report")).toString());
    expect(report.holoprint.materials).toHaveLength(3);
    expect(report.holoprint.options).toEqual({ opacity: 0.6, animate: false });
    expect(unexpected).toEqual([]);
  });
}
