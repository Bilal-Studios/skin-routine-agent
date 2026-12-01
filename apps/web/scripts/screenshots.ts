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
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const [url = "http://127.0.0.1:3917/skin-routine-agent", outDir = "docs/screenshots/m6"] =
  process.argv.slice(2);

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f.endsWith(".png")) rmSync(path.join(outDir, f));

const browser = await chromium.launch({ channel: "chrome" });
let failed = false;

async function open(
  width: number,
  height: number,
  mode: "dark" | "light",
  query = "",
  keepIntro = false,
) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: mode });
  await page.goto(`${url}${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const skip = page.getByRole("button", { name: /skip to the result/i });
  if (!keepIntro && (await skip.isVisible().catch(() => false))) await skip.click();
  if (mode === "light") {
    await page.locator("#theme-select").selectOption("light");
    await page.waitForTimeout(150);
  }
  return page;
}

async function checkScroll(page: Page, label: string) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  const ok = m.scrollWidth <= m.innerWidth;
  if (!ok) failed = true;
  console.log(
    `scroll ${label}: scrollWidth=${m.scrollWidth} innerWidth=${m.innerWidth} ${ok ? "OK" : "OVERFLOW"}`,
  );
}

async function shot(page: Page, name: string, fullPage = false) {
  const file = path.join(outDir, `${name}.png`);
  await page.waitForTimeout(450);
  await page.screenshot({ path: file, fullPage });
  console.log(`saved ${file}`);
}

// 0. The intro overlay a first-time visitor sees (blurred page + PLAY DEMO).
for (const [w, h] of [
  [1280, 860],
  [390, 844],
] as const) {
  const page = await open(w, h, "dark", "", true);
  await shot(page, `${w}-dark-intro`);
  await page.close();
}

// 1. Desktop, dark: mid-playback with a glowing tool chip, then the final state.
{
  const page = await open(1280, 860, "dark");
  await page.getByRole("button", { name: "Restart", exact: true }).click();
  await page.locator('.chip[data-state="running"]').first().waitFor({ timeout: 8000 });
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const running = await page.locator('.chip[data-state="running"]').count();
  const placeholder = await page.locator(".routine-placeholder").count();
  if (running < 1 || placeholder !== 1) failed = true;
  console.log(`mid-playback: runningChips=${running} placeholder=${placeholder}`);
  await shot(page, "1280-dark-mid-playback");

  await page.getByRole("button", { name: "Skip to result", exact: true }).click();
  await page.locator(".hero-card").waitFor();
  await shot(page, "1280-dark");
  await checkScroll(page, "1280 dark routine");

  // Scenario switching updates the routine card.
  const personas = page.locator(".persona");
  const count = await personas.count();
  for (let i = 0; i < count; i++) {
    await personas.nth(i).click();
    if ((await personas.nth(i).getAttribute("aria-pressed")) !== "true") {
      throw new Error(`persona ${i} did not become active`);
    }
    const skipBtn = page.getByRole("button", { name: /skip to result/i });
    if (await skipBtn.isEnabled()) await skipBtn.click();
    await page.locator(".hero-card").waitFor();
  }
  console.log(`scenario switching across ${count} personas: OK`);
  await personas.nth(0).click();
  await page.getByRole("button", { name: /skip to result/i }).click();
  await page.locator(".hero-card").waitFor();

  // Tabs: click, keyboard and deep link.
  await page.getByRole("tab", { name: "Checks" }).click();
  if (!page.url().includes("tab=checks")) failed = true;
  await page.getByRole("tab", { name: "Checks" }).press("ArrowLeft");
  const sel = await page.getByRole("tab", { name: "Routine" }).getAttribute("aria-selected");
  if (sel !== "true") failed = true;
  console.log(`tabs keyboard: ${sel === "true" ? "OK" : "FAILED"}`);
  await page.close();
}

// 2. Desktop light final state and the Checks tab via deep link.
{
  const page = await open(1280, 860, "light");
  await shot(page, "1280-light");
  await page.close();
}
{
  const page = await open(1280, 860, "dark", "?tab=checks");
  const visible = await page.locator("#checks").isVisible();
  if (!visible) failed = true;
  console.log(`deep link ?tab=checks: ${visible ? "OK" : "FAILED"}`);
  await shot(page, "1280-dark-checks", true);
  await page.close();
}

// 3. Mobile sheet: collapsed and expanded, dark and light.
for (const mode of ["dark", "light"] as const) {
  const page = await open(390, 844, mode);
  const handle = page.locator(".sheet-handle");
  if (mode === "dark") {
    await shot(page, "390-dark-sheet-collapsed");
  }
  await handle.click();
  const expanded = await handle.getAttribute("aria-expanded");
  if (expanded !== "true") failed = true;
  console.log(`390 ${mode} sheet toggle: ${expanded === "true" ? "OK" : "FAILED"}`);
  await shot(page, `390-${mode}-sheet-expanded`);
  await page.close();
}

// 4. Scroll-width checks at 390 and 320 in both themes: routine, sheet open, tool popover, Checks.
for (const width of [390, 320]) {
  for (const mode of ["dark", "light"] as const) {
    const page = await open(width, 760, mode);
    await checkScroll(page, `${width} ${mode} routine`);
    await page.locator('.chip[data-state="done"]').first().click();
    await checkScroll(page, `${width} ${mode} tool popover`);
    await page.locator(".sheet-handle").click();
    await page.waitForTimeout(450);
    await checkScroll(page, `${width} ${mode} sheet expanded`);
    await page.locator(".sheet-handle").click();
    await page.getByRole("tab", { name: "Checks" }).click();
    await checkScroll(page, `${width} ${mode} checks`);
    await page.close();
  }
}

await browser.close();
if (failed) process.exitCode = 1;
