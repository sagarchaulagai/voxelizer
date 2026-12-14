import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { read } from "nbtify-readonly-typeless";
import { unzipSync } from "fflate";
test("convert and download on a repository subpath", async ({
  page,
}, testInfo) => {
  const external: string[] = [];
  page.on("request", (req) => {
    if (!req.url().startsWith("http://127.0.0.1:4281/"))
      external.push(req.url());
  });
  await page.goto("./");
  await expect(page).toHaveTitle("Litematica to MCStructure | Voxelizer");
  await expect(page.getByRole("banner")).toContainText("Voxelizer");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Litematica to MCStructure",
  );
  await expect(
    page.getByRole("link", { name: "GitHub repository" }),
  ).toHaveAttribute(
    "href",
    process.env.VITE_REPOSITORY ||
      "https://github.com/sagarchaulagai/voxelizer",
  );
  await page.getByRole("button", { name: "Browse files" }).waitFor();
  await page.screenshot({
    path: testInfo.outputPath("start.png"),
    fullPage: true,
  });
  await expect(
    page.getByRole("button", { name: "Convert to MCStructure" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Help" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .locator("input[type=file]")
    .setInputFiles("tests/fixtures/garden.litematic");
  await expect(page.getByText("garden.litematic")).toBeVisible();
  await page.getByRole("button", { name: "Convert to MCStructure" }).click();
  await expect(page.getByText("Conversion complete")).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("result.png"),
    fullPage: true,
  });
  async function download(label: string) {
    const start = page.waitForEvent("download");
    await page.getByRole("button", { name: label }).click();
    return readFile(await (await start).path());
  }
  const result = (
    await read(await download("Download MCStructure"), {
      endian: "little",
      compression: null,
    })
  ).data;
  expect(result).toMatchObject({ format_version: 1 });
  expect(
    JSON.parse((await download("Download report")).toString()).counts.exact,
  ).toBe(12);
  await page.getByRole("button", { name: "Edit settings" }).click();
  await page.getByLabel("Region export").selectOption("split");
  await page.getByLabel("Chunk X").fill("1");
  await page.getByRole("button", { name: "Convert to MCStructure" }).click();
  expect(Object.keys(unzipSync(await download("Download ZIP")))).toHaveLength(
    3,
  );
  await page.getByRole("button", { name: "Convert another file" }).click();
  await expect(
    page.getByRole("button", { name: "Browse files" }),
  ).toBeVisible();
  expect(external).toEqual([]);
});
test("invalid input is recoverable and settings remain accessible", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.litematic",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("bad data"),
  });
  await expect(page.getByRole("alert")).toContainText("NBT");
  await page.getByRole("button", { name: "Remove file" }).click();
  await page.getByRole("button", { name: "Advanced" }).click();
  await page.getByLabel("Strict conversion mode").check();
  await expect(page.getByLabel("Unsupported blocks")).toBeDisabled();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(
    page.getByRole("button", { name: "Switch to dark theme" }),
  ).toBeVisible();
});
