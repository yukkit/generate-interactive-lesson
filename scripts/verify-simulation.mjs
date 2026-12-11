import { mkdir, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { fitsViewport, readVisibleNumber } from "./browser-reading.mjs";
import { watchOfflineResources } from "./browser-resources.mjs";

const presets = [
  { viewport: { width: 1280, height: 720 }, hasTouch: false },
  { viewport: { width: 1024, height: 768 }, hasTouch: true },
  { viewport: { width: 390, height: 844 }, hasTouch: true },
];
const range = value => Array.isArray(value) && value.length === 2 &&
  value.every(Number.isFinite) && value[0] <= value[1];

export async function verifySimulation(html, exercise, screenshots) {
  const file = pathToFileURL(await realpath(html)).href;
  if (typeof exercise !== "function") throw new Error("The check module must default-export an exercise function");
  await mkdir(screenshots, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
  const views = [];
  try {
    for (const { viewport, hasTouch } of presets) {
      const page = await browser.newPage({
        viewport, offline: true, hasTouch, isMobile: hasTouch,
        deviceScaleFactor: hasTouch ? 2 : 1, reducedMotion: "reduce",
      });
      page.setDefaultTimeout(10000);
      const checkpoints = [];
      const issues = [];
      const visited = new Set();
      page.on("pageerror", error => issues.push({ message: error.message }));
      watchOfflineResources(page, file, message => {
        if (!issues.some(issue => issue.message === message)) issues.push({ message });
      });

      async function checkpoint(id, { figure, readings = [], inViewport = [] } = {}) {
        if (!/^[a-z][a-z0-9-]*$/u.test(id) || visited.has(id)) throw new Error(`Invalid or duplicate checkpoint: ${id}`);
        visited.add(id);
        const path = join(screenshots, `${viewport.width}-${id}.png`);
        const results = [];
        if (await page.evaluate(width => document.documentElement.scrollWidth > width + 1, viewport.width)) {
          issues.push({ checkpoint: id, message: "The page overflows the viewport horizontally" });
        }
        for (const selector of inViewport) {
          if (!(await fitsViewport(page.locator(selector)))) {
            issues.push({ checkpoint: id, message: `${selector} is not fully visible in the current viewport` });
          }
        }
        for (const { selector, between } of readings) {
          if (typeof selector !== "string" || !range(between)) throw new Error(`Invalid reading check at ${id}`);
          const { text, actual } = await readVisibleNumber(page.locator(selector));
          const pass = Number.isFinite(actual) && actual >= between[0] && actual <= between[1];
          results.push({ selector, between, actual, pass });
          if (!pass) issues.push({ checkpoint: id, message: `${selector} expected [${between.join(", ")}], got ${text || "no visible number"}` });
        }
        if (inViewport.length) {
          await page.screenshot({ path, animations: "disabled", caret: "hide" });
        } else if (figure) {
          await page.locator(figure).screenshot({ path, animations: "disabled", caret: "hide" });
        } else {
          await page.screenshot({ path, fullPage: true, animations: "disabled", caret: "hide" });
        }
        checkpoints.push({ id, path, readings: results });
      }

      try {
        await page.goto(file);
        await exercise({ page, viewport, hasTouch, checkpoint });
        if (!checkpoints.length) issues.push({ message: "The exercise must capture at least one checkpoint" });
      } catch (error) {
        issues.push({ message: error.message });
      } finally {
        await page.close();
      }
      views.push({ viewport, hasTouch, checkpoints, issues });
    }
  } finally {
    await browser.close();
  }
  return { passed: views.every(view => !view.issues.length), views };
}

if (import.meta.main) {
  const [html, checks, screenshots] = process.argv.slice(2);
  if (!html || !checks || !screenshots) throw new Error("Usage: node scripts/verify-simulation.mjs lesson.html checks.mjs storyboard/");
  const { default: exercise } = await import(pathToFileURL(resolve(checks)).href);
  const result = await verifySimulation(html, exercise, screenshots);
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) process.exitCode = 1;
}
