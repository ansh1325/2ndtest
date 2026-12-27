import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

async function main() {
  const studioPath = path.resolve(process.cwd(), "automations", "creatives-and-reel-studio.html");
  const slidesDir = path.resolve(process.cwd(), "marketing", "creatives", "slides");
  const creativesDir = path.resolve(process.cwd(), "marketing", "creatives");
  await fs.mkdir(slidesDir, { recursive: true });
  await fs.mkdir(creativesDir, { recursive: true });

  const fileUrl = `file:///${studioPath.replace(/\\/g, "/")}`;
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
    const page = await context.newPage();

    // 1. Portrait 4:5 carousel slides (1080x1350) for LinkedIn Document Ads / IG
    for (let i = 0; i < 5; i++) {
      await page.goto(`${fileUrl}?mode=slide&index=${i}`, { waitUntil: "load" });
      const outPath = path.join(slidesDir, `slide-${i + 1}.png`);
      await page.screenshot({ path: outPath, type: "png" });
      console.log(`Exported 1080x1350 slide -> ${outPath}`);
    }

    // 2. Widescreen 16:9 presentation/feed slides (1920x1080)
    await page.setViewportSize({ width: 1920, height: 1080 });
    for (let i = 0; i < 5; i++) {
      await page.goto(`${fileUrl}?mode=slide16x9&index=${i}`, { waitUntil: "load" });
      const outPath = path.join(slidesDir, `slide-${i + 1}-16x9.png`);
      await page.screenshot({ path: outPath, type: "png" });
      console.log(`Exported 1920x1080 slide -> ${outPath}`);
    }

    // 3. Export deterministic 1080x1920 9:16 vertical hook PNG if image-generator JPG is absent
    const hookJpg = path.join(creativesDir, "reel-frame-hook-9x16.jpg");
    let hasGeneratorHook = false;
    try {
      await fs.access(hookJpg);
      hasGeneratorHook = true;
    } catch {
      hasGeneratorHook = false;
    }
    if (!hasGeneratorHook) {
      await page.setViewportSize({ width: 1080, height: 1920 });
      await page.goto(`${fileUrl}?mode=reelhook`, { waitUntil: "load" });
      const hookPng = path.join(creativesDir, "reel-frame-hook-9x16.png");
      await page.screenshot({ path: hookPng, type: "png" });
      console.log(`Exported 9:16 hook PNG -> ${hookPng}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
