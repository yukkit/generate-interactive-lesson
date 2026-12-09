import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "playwright";
import { compileLesson } from "../scripts/build.mjs";

test("phone lesson puts the prediction before the diagram and allows exploration, remediation and retry", { timeout: 30000 }, async () => {
  const folder = new URL("../examples/lever/", import.meta.url);
  const input = async name => JSON.parse(await readFile(new URL(name + ".json", folder), "utf8"));
  const plan = await input("plan");
  const content = await input("content");
  const { html } = await compileLesson(plan, content, { root: folder.pathname });
  const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
    await page.route("https://lesson.test/", route => route.fulfill({ contentType: "text/html", body: html }));
    await page.goto("https://lesson.test/");
    const frame = page.locator("#stage iframe").contentFrame();
    const button = text => page.getByRole("button", { name: text, exact: true });
    const tap = text => button(text).tap();
    const heading = page.getByRole("heading", { level: 2 });
    const meter = frame.locator("#beam");
    await meter.waitFor();
    await page.waitForFunction(() => document.querySelector("#phase").textContent === "先观察");
    assert.equal(await heading.textContent(), "重的一边一定会下沉吗？");
    assert.ok(await page.getByText("学习目标", { exact: true }).isVisible());
    assert.equal(await meter.getAttribute("transform"), "rotate(0 240 132)");

    await tap("继续");
    assert.equal(await heading.textContent(), "松手，再移动砝码");
    const requiredOrder = await page.evaluate(() => ["#beat-intro", "#visual", "#beat-actions"]
      .map(selector => document.querySelector(selector).getBoundingClientRect().top));
    assert.ok(requiredOrder[0] < requiredOrder[1] && requiredOrder[1] < requiredOrder[2]);
    await tap("继续");
    const slider = page.getByRole("slider");
    assert.equal(await button("继续").isDisabled(), true);
    await slider.press("ArrowRight");
    await slider.press("ArrowRight");
    await page.getByText("已达成目标", { exact: true }).waitFor();
    await tap("继续");
    await tap("砝码受到的重力");
    assert.ok(await page.getByText("再想一想", { exact: true }).isVisible());
    await tap("查看提示");
    assert.equal(await heading.textContent(), "比较两个乘积");
    await tap("回到原题再试");
    await tap("重力乘以力臂");
    await tap("继续");
    assert.ok(await page.getByText("回顾", { exact: true }).isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await browser.close();
  }
});

test("a calculated slider goal accepts its reachable decimal step in the browser", { timeout: 30000 }, async () => {
  const folder = new URL("../examples/double-slit/", import.meta.url);
  const input = async name => JSON.parse(await readFile(new URL(name + ".json", folder), "utf8"));
  const plan = await input("plan");
  const content = await input("content");
  const goal = plan.acts[0].beats.find(beat => beat.id === "match-pattern").goal;
  const sample = 0.2 + 2 * 0.05;
  Object.assign(goal, {
    expression: "d",
    variables: { d: "slit-gap" },
    between: [sample, sample],
    sample: { "slit-gap": sample },
  });
  content.beats["match-pattern"].controls[0].initial = 0.25;
  const { html } = await compileLesson(plan, content, { root: folder.pathname });
  const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
  try {
    const page = await browser.newPage();
    await page.route("https://lesson.test/", route => route.fulfill({ contentType: "text/html", body: html }));
    await page.goto("https://lesson.test/");
    const next = page.getByRole("button", { name: "继续", exact: true });
    await next.click();
    assert.ok(await next.isDisabled());
    const slit = page.getByRole("slider", { name: "缝距 d" });
    await slit.press("ArrowRight");
    assert.equal(await slit.inputValue(), "0.3");
    assert.ok(await next.isEnabled());
    await slit.press("ArrowRight");
    assert.ok(await next.isDisabled());
  } finally {
    await browser.close();
  }
});
