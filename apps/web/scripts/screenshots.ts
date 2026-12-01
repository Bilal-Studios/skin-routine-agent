/**
 * Screenshots of the production build for the PR, plus layout checks.
 *
 *   pnpm --filter @skin-routine-agent/web build
 *   pnpm --filter @skin-routine-agent/web start -p 3917
 *   node apps/web/scripts/screenshots.ts http://127.0.0.1:3917/skin-routine-agent docs/screenshots/m4
 *
 * Uses the locally installed Chrome (`channel: "chrome"`), so no browser download is needed.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const [url = "http://127.0.0.1:3917/skin-routine-agent", outDir = "docs/screenshots/m4"] =
  process.argv.slice(2);

const widths = [1280, 390] as const;
const schemes = ["light", "dark"] as const;

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
let failed = false;

for (const width of widths) {
  for (const colorScheme of schemes) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 0) {
      failed = true;
      console.error(`${width}px ${colorScheme}: horizontal overflow of ${overflow}px`);
    } else {
      console.log(`${width}px ${colorScheme}: no horizontal scroll`);
    }
    const file = path.join(outDir, `${width}-${colorScheme}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`saved ${file}`);
    await page.close();
  }
}

// 390 px with the full reply open: the reflowed tables must not overflow either.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.locator("details.reply summary").click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) {
    failed = true;
    console.error(`390px reply open: horizontal overflow of ${overflow}px`);
  } else {
    console.log("390px reply open: no horizontal scroll");
  }
  const file = path.join(outDir, "390-light-reply-open.png");
  await page.locator("#demo-title").locator("xpath=ancestor::section").screenshot({ path: file });
  console.log(`saved ${file}`);

  // Replay: deterministic, no page jump, focus stays on the button.
  const button = page.getByRole("button", { name: "Replay" });
  await button.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await button.click();
  const playing = await page.getByRole("button", { name: "Show full replay" }).count();
  await page.waitForTimeout(4200);
  const after = await page.evaluate(() => window.scrollY);
  const label = await page.evaluate(() => document.activeElement?.textContent);
  const ok = playing === 1 && before === after && label === "Replay";
  if (!ok) failed = true;
  console.log(
    `replay: playing=${playing} scroll ${before}->${after} focused="${label}" ${ok ? "ok" : "FAILED"}`,
  );
  await page.close();
}

await browser.close();
if (failed) process.exitCode = 1;
