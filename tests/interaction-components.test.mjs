import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifySimulation } from "../scripts/verify-simulation.mjs";

test("packs reusable interactions and they work offline on desktop, tablet, and phone", async () => {
  const folder = await mkdtemp(join(tmpdir(), "lesson-components-"));
  const html = join(folder, "lesson.html");
  const embed = fileURLToPath(new URL("../scripts/embed-simulation.mjs", import.meta.url));
  try {
    await copyFile(new URL("./fixtures/interaction-components.html", import.meta.url), html);
    execFileSync(process.execPath, [embed, html]);
    const exportText = await readFile(html, "utf8");
    execFileSync(process.execPath, [embed, html]);
    assert.equal(await readFile(html, "utf8"), exportText);
    const report = await verifySimulation(html, async ({ page, hasTouch, checkpoint }) => {
      assert.equal(await page.evaluate(() => navigator.maxTouchPoints > 0), hasTouch);
      async function drag(start, end) {
        if (hasTouch) {
          const touch = await page.context().newCDPSession(page);
          await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [end] });
          await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await touch.detach();
        } else {
          await page.mouse.move(start.x, start.y);
          await page.mouse.down();
          await page.mouse.move(end.x, end.y);
          await page.mouse.up();
        }
      }
      const plot = page.getByRole("slider", { name: "函数的横坐标" });
      await plot.press("End");
      await checkpoint("plot-end", { readings: [{ selector: "#value", between: [3, 3] }] });
      const box = await plot.boundingBox();
      const start = { x: box.x + box.width - 14, y: box.y + 100 };
      const end = { x: box.x + (46 + box.width - 14) / 2, y: start.y };
      await drag(start, end);
      await checkpoint("plot-center", { figure: "#plot", readings: [{ selector: "#value", between: [-1, -.99] }] });

      const orbit = page.locator("#orbit");
      await orbit.scrollIntoViewIfNeeded();
      const pixels = () => orbit.evaluate(canvas => canvas.toDataURL());
      const initial = await pixels();
      await orbit.press("ArrowRight");
      assert.notEqual(await pixels(), initial);
      await orbit.press("Home");
      assert.equal(await pixels(), initial);
      const bounds = await orbit.boundingBox();
      await drag({ x: bounds.x + 35, y: bounds.y + 60 }, { x: bounds.x + 120, y: bounds.y + 90 });
      assert.notEqual(await pixels(), initial);
      await checkpoint("rotated", { figure: "#orbit" });
      await page.getByRole("button", { name: "恢复视角" }).click();
      assert.equal(await pixels(), initial);

      const steps = page.locator("#sequence li:visible");
      const next = page.getByRole("button", { name: "下一步" });
      assert.equal(await steps.count(), 1);
      await next.press("Enter");
      await next.press("Enter");
      assert.equal(await steps.count(), 3);
      assert.equal(await next.getAttribute("aria-disabled"), "true");
      await page.getByRole("button", { name: "上一步" }).click();
      assert.equal(await steps.count(), 2);
      await checkpoint("step-back", { figure: "#sequence" });

      const play = page.getByRole("button", { name: "播放／暂停" });
      const seek = page.getByRole("slider", { name: "动画时间（秒）" });
      await seek.press("End");
      await checkpoint("animation-end", { readings: [{ selector: "#motion-distance", between: [6, 6] }] });
      await play.click();
      await page.waitForFunction(() => {
        const value = Number(document.querySelector("#motion-time").value);
        return value > 0 && value < 2;
      });
      await play.click();
      assert.equal(await play.getAttribute("aria-pressed"), "false");
      const paused = await seek.inputValue();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await seek.inputValue(), paused);
      await seek.press("Home");
      await checkpoint("animation-start", { readings: [{ selector: "#motion-distance", between: [0, 0] }] });
      await page.clock.install();
      await page.evaluate(() => {
        window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 100);
      });
      await play.click();
      await page.clock.runFor(3100);
      assert.equal(await seek.inputValue(), "3");
      assert.equal(await play.getAttribute("aria-pressed"), "false");
    }, join(folder, "storyboard"));
    assert.equal(report.passed, true, JSON.stringify(report.views.map(view => view.issues)));
    assert.deepEqual(report.views.map(({ viewport, hasTouch }) => ({ ...viewport, hasTouch })), [
      { width: 1280, height: 720, hasTouch: false },
      { width: 1024, height: 768, hasTouch: true },
      { width: 390, height: 844, hasTouch: true },
    ]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
