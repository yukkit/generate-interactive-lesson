import assert from "node:assert/strict";
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { chromium } from "playwright";
import { compileLesson } from "../scripts/build.mjs";
import { openEditor } from "../scripts/edit.mjs";

test("the teacher can replace a figure and edit a question with a verified export", { timeout: 90000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "lesson-editor-"));
  const source = join(dir, "source");
  const destination = join(dir, "revision");
  const fixture = filename => readFile(new URL("../examples/cross-product/" + filename, import.meta.url));
  let running;
  let browser;
  try {
    await mkdir(source);
    const [sourcePlan, sourceContent, originalFigure] = await Promise.all(["plan.json", "content.json", "vectors.html"].map(fixture));
    const plan = JSON.parse(sourcePlan);
    const content = JSON.parse(sourceContent);
    const question = plan.acts[0].beats.find(beat => beat.id === "decide-direction");
    const questionId = "maximize-control-1";
    for (const beat of plan.acts[0].beats) if (beat.next === question.id) beat.next = questionId;
    content.beats[questionId] = content.beats[question.id];
    delete content.beats[question.id];
    question.id = questionId;
    question.misconceptions = { "direction-unchanged": "direction-hint" };
    content.beats[question.id].choices[1].misconception = "direction-unchanged";
    const originalContent = JSON.stringify(content);
    await Promise.all([["plan.json", JSON.stringify(plan)], ["content.json", originalContent], ["vectors.html", originalFigure]]
      .map(([name, data]) => writeFile(join(source, name), data)));
    const original = await compileLesson(plan, content, {
      root: source, tutorOrigin: "https://classroom.example",
    });
    await writeFile(join(source, "lesson.html"), original.html);

    running = await openEditor(source, destination);
    browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
    const page = await browser.newPage({ locale: "zh-CN", viewport: { width: 1360, height: 900 } });
    await page.goto(running.url);
    const preview = page.frameLocator("#preview");
    await preview.getByRole("heading", { name: "同样长的箭头，能围出不同的面积" }).waitFor();
    const readFigure = originalFigure.toString("utf8");
    const replaceWith = buffer => page.getByLabel("替换文件").setInputFiles({ name: "vectors.html", mimeType: "text/html", buffer });
    await replaceWith(Buffer.from(readFigure.replace("Math.abs(b).toFixed(2)", "(Math.abs(b) + .25).toFixed(2)")
      .replace('id="signed"', 'id="signed" style="position:absolute;left:-9999px"')));
    await page.getByRole("button", { name: "验证并另存" }).click();
    await page.getByText(/Reading area at/).waitFor();
    assert.match(await page.getByRole("status").textContent(), /Reading vertical at.*no visible numeric value/);
    await assert.rejects(access(destination), { code: "ENOENT" });
    await page.getByRole("button", { name: "还原原文件" }).click();
    const revisedFigure = Buffer.from(readFigure.replace("z 分量", "z 轴分量"));
    await replaceWith(revisedFigure);

    await page.getByRole("button", { name: "如果 v 转到 u 的另一侧？" }).click();
    await preview.getByRole("heading", { name: "如果 v 转到 u 的另一侧？" }).waitFor();
    await page.getByRole("group", { name: "选项 2" }).getByRole("radio").check();
    await page.getByRole("button", { name: "更新预览" }).click();
    await page.getByText("预览已更新").waitFor();
    await preview.getByRole("button", { name: "面积相同，方向翻转" }).click();
    await preview.getByRole("button", { name: "查看提示" }).click();
    await preview.getByRole("heading", { name: "现在让右手帮你判断" }).waitFor();
    await page.getByRole("group", { name: "选项 1" }).getByRole("radio").check();
    await page.getByLabel("学生看到的文字").fill("把 v 从 +90° 转到 −90°。比较两种状态的面积和叉积方向。");
    await page.getByRole("group", { name: "选项 1" }).getByLabel("作答反馈").fill("两边的面积都是 1，叉积指向相反。");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.getByRole("button", { name: "更新预览" }).click();
    await preview.getByText("把 v 从 +90° 转到 −90°。比较两种状态的面积和叉积方向。").waitFor();
    await preview.getByRole("button", { name: "面积相同，方向翻转" }).click();
    await preview.getByText("两边的面积都是 1，叉积指向相反。").waitFor();
    await page.getByRole("button", { name: "验证并另存" }).click();
    await page.getByRole("link", { name: "下载课件 HTML" }).waitFor();
    const saved = JSON.parse(await readFile(join(destination, "content.json"), "utf8"));
    assert.equal(saved.beats[questionId].choices[0].feedback, "两边的面积都是 1，叉积指向相反。");
    assert.deepEqual(await readFile(join(destination, saved.figures.model.file)), revisedFigure);
    assert.equal(await readFile(join(source, "content.json"), "utf8"), originalContent);
    assert.deepEqual(await readFile(join(source, "vectors.html")), originalFigure);
    const exported = await readFile(join(destination, "lesson.html"), "utf8");
    assert.match(exported, /"tutorOrigin":"https:\/\/classroom.example"/);
    const report = JSON.parse(await readFile(join(destination, "validation.json"), "utf8"));
    assert.equal(report.readings.length, 14);
    assert.ok(report.readings.every(check => check.pass));
    assert.equal(new Set(report.storyboard.map(frame => frame.path)).size, report.storyboard.length);
    const openingFrames = report.storyboard.filter(frame => frame.beat === plan.start && frame.control === undefined);
    assert.deepEqual(openingFrames.map(frame => frame.viewport), [1280, 390]);
    assert.notEqual(openingFrames[0].path, openingFrames[1].path);
    for (const frame of openingFrames) {
      const screenshot = await readFile(join(destination, frame.path));
      assert.equal(screenshot.readUInt32BE(16), frame.viewport);
    }
  } finally {
    await browser?.close();
    if (running) await new Promise(resolve => running.server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
