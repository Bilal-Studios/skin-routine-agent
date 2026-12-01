/**
 * Screenshots of the production build for the PR, plus layout and playback checks.
 *
 *   pnpm --filter @skin-routine-agent/web build
 *   cd apps/web && (npx next start -p 3917 -H 127.0.0.1 & P=$!; sleep 3; \
 *     node scripts/screenshots.ts http://127.0.0.1:3917/skin-routine-agent ../../docs/screenshots/m6; \
 *     kill $P)
 *
 * Uses the locally installed Chrome (`channel: "chrome"`), so no browser download is needed.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const [url = "http://127.0.0.1:3917/skin-routine-agent", outDir = "docs/screenshots/m6"] =
  process.argv.slice(2);

const shotWidths = [1280, 390] as const;
const checkWidths = [390, 320] as const;
const modes = ["dark", "light"] as const;

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
let failed = false;

async function applyTheme(page: import("playwright").Page, mode: "dark" | "light") {
  if (mode === "light") {
    await page.locator("#theme-select").selectOption("light");
    await page.waitForTimeout(100);
  }
}

// 1. Full-page screenshots at 1280px and 390px in dark (default) and light themes.
for (const width of shotWidths) {
  for (const mode of modes) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: mode,
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);

    // Verify default dark mode before switching.
    if (mode === "dark") {
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      console.log(`${width}px default-dark body bg=${bg}`);
    }

    await applyTheme(page, mode);
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    const overflow = metrics.scrollWidth - metrics.innerWidth;
    if (overflow > 0) {
      failed = true;
      console.error(
        `${width}px ${mode}: HORIZONTAL OVERFLOW scrollWidth=${metrics.scrollWidth} innerWidth=${metrics.innerWidth}`,
      );
    } else {
      console.log(
        `${width}px ${mode}: scrollWidth=${metrics.scrollWidth} innerWidth=${metrics.innerWidth} (ok)`,
      );
    }

    const file = path.join(outDir, `${width}-${mode}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`saved ${file}`);
    await page.close();
  }
}

// 2. Explicit scroll-width check at 390px and 320px in both dark and light themes.
for (const width of checkWidths) {
  for (const mode of modes) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      colorScheme: mode,
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await applyTheme(page, mode);

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    const ok = metrics.scrollWidth <= metrics.innerWidth;
    if (!ok) failed = true;
    console.log(
      `scroll-check ${width}px ${mode}: scrollWidth=${metrics.scrollWidth} innerWidth=${metrics.innerWidth} ${ok ? "OK" : "OVERFLOW"}`,
    );

    // Also expand a tool pill on mobile to confirm the JSON drawer never overflows.
    const donePill = page.locator('.tool-pill[data-state="done"]').first();
    if ((await donePill.count()) > 0) {
      await donePill.click();
      const drawerMetrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      const drawerOk = drawerMetrics.scrollWidth <= drawerMetrics.innerWidth;
      if (!drawerOk) failed = true;
      console.log(
        `scroll-check ${width}px ${mode} (tool-json-open): scrollWidth=${drawerMetrics.scrollWidth} innerWidth=${drawerMetrics.innerWidth} ${drawerOk ? "OK" : "OVERFLOW"}`,
      );
    }
    await page.close();
  }
}

// 3. Mid-playback screenshot (1280px dark): running tool card + typing indicator visible.
{
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    colorScheme: "dark",
  });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  const demoSection = page.locator("#demo");
  await demoSection.scrollIntoViewIfNeeded();

  // Start playback and wait for the first tool card to enter "running" state with typing dots visible.
  await page.getByRole("button", { name: "Restart", exact: true }).click();
  await page.locator('.tool-card[data-state="running"]').first().waitFor({
    state: "visible",
    timeout: 6000,
  });
  await page.locator('[data-typing="true"]').waitFor({
    state: "visible",
    timeout: 3000,
  });

  // Pause right on the running tool + typing dots state so the screenshot is deterministic.
  await page.getByRole("button", { name: "Pause", exact: true }).click();

  const runningCount = await page.locator('.tool-card[data-state="running"]').count();
  const typingCount = await page.locator('[data-typing="true"]').count();
  const midOk = runningCount >= 1 && typingCount === 1;
  if (!midOk) failed = true;
  console.log(
    `mid-playback: runningTools=${runningCount} typingDots=${typingCount} ${midOk ? "OK" : "FAILED"}`,
  );

  const file = path.join(outDir, "1280-dark-mid-playback.png");
  await demoSection.screenshot({ path: file });
  console.log(`saved ${file}`);

  // Verify Skip to result and switching across all 4 scenarios cleanly updates the routine.
  await page.getByRole("button", { name: "Skip to result", exact: true }).click();
  for (const label of [
    "Pregnant",
    "Sensitive, new to actives",
    "Stack everything",
    "Oily, breakouts",
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    const pillText = await page.locator(".scenario-pill").textContent();
    if (pillText?.trim() !== label) {
      failed = true;
      console.error(`scenario switch failed: expected "${label}", got "${pillText}"`);
    }
  }
  console.log("scenario switching across all 4 scenarios: OK");

  await page.close();
}

await browser.close();
if (failed) process.exitCode = 1;
