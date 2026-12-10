import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { buildCourse, courseStatus, reviewChapter } from "../scripts/course.mjs";

const tutor = { brief: "Compare linear relationships.", fallback: "Compare two points." };
const interceptHelp = "Read y where the line crosses the vertical axis.";
const chapters = [
  { id: "slope", title: "Slope", objective: "Compute rise over run.", sourceUnitIds: ["rate"] },
  { id: "intercept", title: "Intercept", objective: "Read the value at x = 0.", sourceUnitIds: ["origin"] },
];
const outline = {
  version: 1, id: "linear", title: "Read a line", summary: "Connect slope and intercept.", language: "en",
  tutor, chapters,
  sourceUnits: [
    { id: "rate", source: "notes.md", location: "lines 1–20", topic: "Rise divided by run" },
    { id: "origin", source: "notes.md", location: "lines 21–40", topic: "Where a line meets the vertical axis" },
  ],
};
const writeJson = (path, value) => writeFile(path, JSON.stringify(value));

async function writeChapter(folder, chapter) {
  const root = join(folder, "chapters", chapter.id);
  await mkdir(root, { recursive: true });
  const plan = {
    version: 1, id: chapter.id, title: chapter.title, summary: chapter.objective, language: "en",
    start: "intro", sourceUnitIds: chapter.sourceUnitIds,
    objectives: [{ id: "idea", text: chapter.objective }],
    acts: [{ id: "main", objectiveIds: ["idea"], sourceUnitIds: chapter.sourceUnitIds, beats: [
      { id: "intro", type: "explain", intent: "Prepare for a checkpoint", next: "check" },
      { id: "check", type: "mcq", intent: "Check understanding", next: "end", onWrong: "hint", misconceptions: { swapped: "hint" } },
      { id: "hint", type: "explain", intent: "Reteach", next: "check" },
      { id: "end", type: "end", intent: "Wrap up" },
    ] }],
  };
  const content = { figures: {}, beats: {
    intro: { title: chapter.title + " introduction", text: chapter.objective },
    check: { title: "Choose the definition", text: "Which definition fits?", choices: [
      { label: chapter.objective, correct: true, feedback: "Yes." },
      { label: "Use any point.", correct: false, feedback: "Look at the axes.", misconception: "swapped" },
    ] },
    hint: { title: "Look at the axes", text: chapter.objective },
    end: { title: chapter.title + " recap", text: "Summarize what you learned." },
  } };
  if (chapter.id === "intercept") content.tutor = { brief: chapter.objective, fallback: interceptHelp };
  await Promise.all([writeJson(join(root, "plan.json"), plan), writeJson(join(root, "content.json"), content)]);
  return content;
}

test("reviews independent revisions and joins the verified chapters into one offline course", async () => {
  const folder = await mkdtemp(join(tmpdir(), "lesson-course-"));
  const status = async () => (await courseStatus(folder)).chapters.map(chapter => chapter.status);
  const courseFile = join(folder, "course.json");
  try {
    await writeJson(courseFile, outline);
    assert.deepEqual(await status(), ["pending", "pending"]);
    await writeChapter(folder, chapters[0]);
    const first = await reviewChapter(folder, "slope");
    assert.equal(first.passed, true, JSON.stringify(first.issues));
    assert.ok((await readFile(first.preview, "utf8")).includes("Slope introduction"));
    assert.deepEqual(await status(), ["verified", "pending"]);
    const content = await writeChapter(folder, chapters[1]);
    const second = await reviewChapter(folder, "intercept");
    assert.equal(second.passed, true, JSON.stringify(second.issues));
    assert.deepEqual(await status(), ["verified", "verified"]);
    const secondContent = join(folder, "chapters", "intercept", "content.json");
    content.beats.intro.text += " Check the vertical axis first.";
    await writeJson(secondContent, content);
    assert.deepEqual(await status(), ["verified", "changed"]);

    const exportFile = join(folder, "course.html");
    const result = await buildCourse(folder, exportFile);
    assert.equal(result.passed, true, JSON.stringify(result.issues));
    const exported = await readFile(exportFile, "utf8");
    const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
    try {
      const page = await browser.newPage({ offline: true });
      await page.goto(pathToFileURL(exportFile).href);
      await page.getByRole("heading", { name: "Slope introduction" }).waitFor();
      for (const [index, chapter] of chapters.entries()) {
        await page.getByText("Study help", { exact: true }).click();
        await page.getByText(index === 0 ? tutor.fallback : interceptHelp, { exact: true }).waitFor();
        await page.getByRole("button", { name: "Continue" }).click();
        await page.getByText("Use any point.", { exact: true }).click();
        await page.getByRole("button", { name: "Review the hint", exact: true }).click();
        await page.getByRole("heading", { name: "Look at the axes" }).waitFor();
        await page.getByRole("button", { name: "Try the question again", exact: true }).click();
        await page.getByText(chapter.objective, { exact: true }).click();
        await page.getByRole("button", { name: "Continue" }).click();
        await page.getByRole("heading", { name: chapter.title + " recap" }).waitFor();
        if (index < chapters.length - 1) {
          await page.getByRole("button", { name: "Continue" }).click();
          await page.getByRole("heading", { name: chapters[index + 1].title + " introduction" }).waitFor();
        }
      }
    } finally {
      await browser.close();
    }

    await writeJson(courseFile, { ...outline, chapters: [chapters[0]] });
    await assert.rejects(buildCourse(folder, exportFile), /source units unassigned: origin/);
    assert.equal(await readFile(exportFile, "utf8"), exported);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
