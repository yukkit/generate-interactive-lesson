import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { readVisibleNumber } from "../scripts/browser-reading.mjs";
import { verifySimulation } from "../scripts/verify-simulation.mjs";

test("checks offline exported simulation poses and measures the visible readout", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lesson-simulation-"));
  const helpers = await readFile(new URL("../assets/simulation.js", import.meta.url), "utf8");
  const html = join(directory, "lesson.html");
  const diagram = join(directory, "diagram.svg");
  try {
    await writeFile(diagram, '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="32"/></svg>');
    await writeFile(html, `<!doctype html>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        canvas { display: block; width: 200px; height: 60px; }
        button { touch-action: none; }
        #hidden { position: absolute; left: -9999px; }
        #below-fold { position: absolute; top: 1000px; }
        #clip { height: 10px; overflow: hidden; }
        #clipped { height: 35px; }
        #bordered { width: 120px; height: 42px; border: 14px solid; overflow: hidden; position: relative; }
        #border-clipped { position: absolute; top: 38px; height: 16px; }
        #text-clipped { display: inline-block; width: 10px; overflow: hidden; white-space: nowrap; }
        #frame-below-fold { position: absolute; top: 1000px; }
        #frame-partly-visible { position: fixed; top: calc(100vh - 60px); right: 0; width: 90px; height: 100px; }
        #frame-hidden { visibility: hidden; }
      </style>
      <canvas></canvas>
      <button id="handle">Drag</button><output id="position" class="readout">0</output>
      <output class="readout" style="opacity:0">10</output>
      <button id="reset">Reset</button><output id="hidden">0</output>
      <button id="below-fold">Continue</button>
      <div id="clip"><button id="clipped">Partly clipped</button></div>
      <div id="bordered"><output id="border-clipped">145</output></div>
      <output id="text-clipped">12345</output>
      <iframe id="frame-below-fold" sandbox="allow-scripts" srcdoc="<output>42</output>"></iframe>
      <iframe id="frame-partly-visible" sandbox="allow-scripts" srcdoc="<output>32</output>"></iframe>
      <iframe id="frame-hidden" sandbox="allow-scripts" srcdoc="<output>43</output>"></iframe>
      <a href="./diagram.svg" target="_blank">Open diagram</a>
      <a href="?mode=projector">Projection mode</a>
      <script>${helpers}</script>
      <script>
        const canvas = document.querySelector("canvas");
        const output = document.querySelector("#position");
        const simulation = LessonSimulation.createSimulation(() => ({ position: 0 }), {
          advance: () => false,
          render({ position }) {
            output.value = position;
            const context = LessonSimulation.canvasContext(canvas, 200, 60);
            context.clearRect(0, 0, 200, 60);
            context.fillRect(position, 0, 10, 20);
          },
        });
        const drag = LessonSimulation.attachDrag(document.querySelector("#handle"), {
          start: event => event.clientX,
          move(event, origin) {
            simulation.state.position = Math.round(event.clientX - origin);
            simulation.wake();
          },
        });
        document.querySelector("#reset").onclick = () => {
          drag.cancel();
          simulation.reset();
        };
        simulation.wake();
      </script>`);
    const check = (expected, selector = "#position") => ({ selector, between: [expected, expected] });
    const report = await verifySimulation(html, async ({ page, checkpoint }) => {
      const handle = page.getByRole("button", { name: "Drag" });
      const { x, y } = await handle.boundingBox();
      await page.mouse.move(x + 10, y + 10);
      await page.mouse.down();
      await page.mouse.move(x + 110, y + 10);
      await page.mouse.up();
      await page.waitForFunction(() => document.querySelector("#position").value === "100");
      await checkpoint("dragged", { figure: "canvas", readings: [check(100, ".readout")] });
      await page.getByRole("button", { name: "Reset" }).click();
      await checkpoint("reset", { readings: [check(0)], inViewport: ["canvas", "#reset"] });
      await checkpoint("invalid-readings", {
        readings: [check(0, "#hidden"), check(10), check(145, "#border-clipped"), check(12345, "#text-clipped")],
      });
      await checkpoint("invalid-viewport", { inViewport: ["#below-fold", "#clipped"] });
      assert.equal((await readVisibleNumber(page.frameLocator("#frame-below-fold").locator("output"))).actual, null);
      assert.equal((await readVisibleNumber(page.frameLocator("#frame-partly-visible").locator("output"))).actual, 32);
      assert.equal((await readVisibleNumber(page.frameLocator("#frame-hidden").locator("output"))).actual, null);
      const popupReady = page.waitForEvent("popup");
      await page.getByRole("link", { name: "Open diagram" }).click();
      const popup = await popupReady;
      await popup.waitForLoadState();
      await popup.close();
      await page.getByRole("link", { name: "Projection mode" }).click();
      await page.waitForURL("**/lesson.html?mode=projector");
      await page.evaluate(() => new Promise(resolve => {
        const image = new Image();
        image.addEventListener("error", resolve, { once: true });
        image.src = "data:image/svg+xml;base64,bogus";
        document.body.append(image);
      }));
    }, join(directory, "storyboard"));
    assert.equal(report.passed, false);
    for (const view of report.views) {
      assert.deepEqual(view.checkpoints.map(({ id, readings }) => [id, readings.map(({ actual, pass }) => [actual, pass])]), [
        ["dragged", [[100, true]]],
        ["reset", [[0, true]]],
        ["invalid-readings", [[null, false], [0, false], [null, false], [null, false]]],
        ["invalid-viewport", []],
      ]);
      assert.deepEqual(view.issues.filter(issue => issue.checkpoint).map(issue => issue.checkpoint),
        ["invalid-readings", "invalid-readings", "invalid-readings", "invalid-readings", "invalid-viewport", "invalid-viewport"]);
      assert.deepEqual(view.issues.filter(issue => issue.checkpoint === "invalid-viewport").map(issue => issue.message), [
        "#below-fold is not fully visible in the current viewport",
        "#clipped is not fully visible in the current viewport",
      ]);
      const screenshot = await readFile(view.checkpoints.find(({ id }) => id === "reset").path);
      const deviceScale = view.viewport.width < 500 ? 2 : 1;
      assert.equal(screenshot.readUInt32BE(20), view.viewport.height * deviceScale);
      assert.deepEqual(view.issues.filter(issue => !issue.checkpoint).map(issue => issue.message),
        [`External resource: ${pathToFileURL(diagram).href}`, "Failed to load resource: net::ERR_INVALID_URL"]);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
