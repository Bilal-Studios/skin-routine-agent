/**
 * Record the demo page transcript replay and convert it to an optimized GIF.
 *
 *   pnpm --filter @skin-routine-agent/web build
 *   cd apps/web && (npx next start -p 3917 -H 127.0.0.1 & P=$!; sleep 3; \
 *     node scripts/record-gif.ts http://127.0.0.1:3917/skin-routine-agent ../../docs/media/demo.gif; \
 *     kill $P)
 *
 * Uses locally installed Chrome (`channel: "chrome"`) and system `ffmpeg`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const MAX_BYTES = 4 * 1024 * 1024;
const [url = "http://127.0.0.1:3917/skin-routine-agent", outFile = "docs/media/demo.gif"] =
  process.argv.slice(2);

async function smoothScrollTo(
  page: import("playwright").Page,
  targetY: number,
  durationMs: number,
): Promise<void> {
  const startY = await page.evaluate(() => window.scrollY);
  const steps = Math.max(1, Math.round(durationMs / 40));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    // Ease in-out cubic for steady, readable motion at 12 fps.
    const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    const y = Math.round(startY + (targetY - startY) * eased);
    await page.evaluate((nextY) => window.scrollTo(0, nextY), y);
    await page.waitForTimeout(40);
  }
}

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "skin-routine-gif-"));
const browser = await chromium.launch({ channel: "chrome" });

try {
  mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    colorScheme: "light",
    recordVideo: { dir: tmpDir, size: { width: 1280, height: 800 } },
  });

  const recordStart = Date.now();
  const page = await context.newPage();
  const video = page.video();
  if (!video) {
    throw new Error("Playwright did not attach a video recorder to the page.");
  }

  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  // Trim the initial blank page-load frames when converting with ffmpeg.
  const trimSeconds = Math.max(0, (Date.now() - recordStart) / 1000);

  // Pause briefly on the hero + side-by-side demo before starting Replay.
  await page.waitForTimeout(600);

  const replayButton = page.getByRole("button", { name: "Replay", exact: true });
  await replayButton.click();

  // Confirm replay started, then wait for it to return to the completed state.
  await page.getByRole("button", { name: "Show full replay", exact: true }).waitFor({
    state: "visible",
    timeout: 5000,
  });
  await replayButton.waitFor({ state: "visible", timeout: 15000 });
  await page.getByText("Checks passed", { exact: true }).waitFor({
    state: "visible",
    timeout: 5000,
  });

  // Hold briefly so the completed chips and routine header are readable.
  await page.waitForTimeout(800);

  // Slowly scroll so the full routine card (AM/PM, night schedule, why not) is framed.
  const routineScrollY = await page.evaluate(() => {
    const routine = document.getElementById("routine-title")?.closest("section");
    if (!routine) return 420;
    const rect = routine.getBoundingClientRect();
    return Math.max(0, Math.round(window.scrollY + rect.top - 24));
  });
  await smoothScrollTo(page, routineScrollY, 900);
  await page.waitForTimeout(1000);

  // Slowly scroll down to the eval results section (safety rules + latency table).
  const evalsScrollY = await page.evaluate(() => {
    const evals = document.getElementById("evals-title");
    if (!evals) return 1100;
    const rect = evals.getBoundingClientRect();
    return Math.max(0, Math.round(window.scrollY + rect.top - 32));
  });
  await smoothScrollTo(page, evalsScrollY, 1200);
  await page.waitForTimeout(1600);

  // Finalize the video file cleanly before invoking ffmpeg.
  await context.close();
  const webmPath = await video.path();
  const palettePath = path.join(tmpDir, "palette.png");
  const filters = "fps=12,scale=960:-1:flags=lanczos";

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      trimSeconds.toFixed(2),
      "-i",
      webmPath,
      "-vf",
      `${filters},palettegen=max_colors=32:stats_mode=diff`,
      "-frames:v",
      "1",
      "-update",
      "1",
      palettePath,
    ],
    { stdio: "inherit" },
  );

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      trimSeconds.toFixed(2),
      "-i",
      webmPath,
      "-i",
      palettePath,
      "-lavfi",
      `${filters}[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle`,
      "-loop",
      "0",
      outFile,
    ],
    { stdio: "inherit" },
  );

  const bytes = statSync(outFile).size;
  const kb = (bytes / 1024).toFixed(1);
  const mb = (bytes / (1024 * 1024)).toFixed(2);
  console.log(`saved ${outFile} (${kb} KB / ${mb} MB)`);

  if (bytes > MAX_BYTES) {
    throw new Error(`GIF exceeds 4 MB limit (${mb} MB)`);
  }
} finally {
  await browser.close();
  rmSync(tmpDir, { recursive: true, force: true });
}
