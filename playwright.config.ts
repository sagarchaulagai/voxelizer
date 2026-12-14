import { defineConfig } from "@playwright/test";
const url = "http://127.0.0.1:4281/voxelizer/";
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  use: { baseURL: url, channel: process.env.CHROME_CHANNEL },
  webServer: {
    command:
      "npm run preview -- --bypass-lock --base /voxelizer/ --port 4281 --strictPort --host 127.0.0.1",
    url,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
