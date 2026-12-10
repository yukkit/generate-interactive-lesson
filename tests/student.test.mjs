import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "playwright";
import { compileLesson } from "../scripts/build.mjs";
import { verifyLesson } from "../scripts/browser.mjs";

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

test("the slit clamp accepts a reachable decimal step from the keyboard", { timeout: 30000 }, async () => {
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
    const frame = page.locator("#stage iframe").contentFrame();
    const enabled = frame.locator('[aria-disabled="false"]');
    await frame.getByRole("button", { name: "切换激光滤片" }).and(enabled).click();
    await next.click();
    assert.ok(await next.isDisabled());
    const slit = frame.getByRole("slider", { name: "双缝夹具缝距" });
    await slit.and(enabled).and(frame.locator('[aria-valuenow="0.25"]')).waitFor();
    await slit.press("ArrowRight");
    await page.getByText("已达成目标", { exact: true }).waitFor();
    assert.equal(await slit.getAttribute("aria-valuenow"), "0.3");
    assert.ok(await next.isEnabled());
    await slit.press("ArrowRight");
    await page.getByText("完成操作目标后继续", { exact: true }).waitFor();
    assert.ok(await next.isDisabled());
  } finally {
    await browser.close();
  }
});

test("an actual screen drag unlocks the lesson, persists, and leads to written feedback and retry", { timeout: 40000 }, async () => {
  const folder = new URL("../examples/double-slit/", import.meta.url);
  const input = async name => JSON.parse(await readFile(new URL(name + ".json", folder), "utf8"));
  const { html } = await compileLesson(await input("plan"), await input("content"), { root: folder.pathname });
  const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true });
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    await page.route("https://lesson.test/", route => route.fulfill({ contentType: "text/html", body: html }));
    await page.goto("https://lesson.test/");
    const button = name => page.getByRole("button", { name, exact: true });
    const next = button("继续");
    const frame = page.locator("#stage iframe").contentFrame();
    const value = frame.locator("#spacing");
    const heading = page.getByRole("heading", { level: 2 });

    await frame.getByRole("button", { name: "切换激光滤片" }).tap();
    await next.tap();
    assert.ok(await next.isDisabled());

    const screen = frame.getByRole("slider", { name: "可拖动的观察屏" });
    await screen.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await screen.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + width * 56 / 80, y + height / 2, { steps: 8 });
    await page.mouse.up();
    await page.getByText("已达成目标", { exact: true }).waitFor();
    assert.equal(await value.textContent(), "6.00 mm");
    await page.reload();
    await page.getByText("已达成目标", { exact: true }).waitFor();
    await value.filter({ hasText: "6.00 mm" }).waitFor();

    await next.tap();
    await next.tap();
    await page.getByLabel("亮纹间距（mm）").fill("0.003");
    await button("提交答案").tap();
    await button("查看提示").tap();
    assert.equal(await heading.textContent(), "算完了，还要换到问题里的单位");
    await button("回到原题再试").tap();
    await page.getByLabel("亮纹间距（mm）").fill("3,00");
    await button("提交答案").tap();
    await next.tap();
    assert.equal(await heading.textContent(), "两个距离一起翻倍");
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
});

test("verification rejects a gesture that changes the instrument but never reaches the goal", { timeout: 60000 }, async () => {
  const folder = new URL("../examples/telescope/", import.meta.url);
  const input = async name => JSON.parse(await readFile(new URL(name + ".json", folder), "utf8"));
  const content = await input("content");
  content.beats.focus.goalGestures[0].gesture.by[0] = .03;
  const report = await verifyLesson(await input("plan"), content, { root: folder.pathname });
  assert.ok(report.issues.some(issue => issue.code === "GESTURE_GOAL_UNREACHABLE" && issue.beat === "focus"));
  assert.ok(report.issues.every(issue => issue.code !== "GESTURE_NOT_REGISTERED"));
});
