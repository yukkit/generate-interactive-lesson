import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { validateContent, validatePlan } from "../scripts/validate.mjs";

const input = async (example, file) => JSON.parse(await readFile(new URL(`../examples/${example}/${file}.json`, import.meta.url)));
const build = fileURLToPath(new URL("../scripts/build.mjs", import.meta.url));

test("both authored fixtures satisfy their plan and figure contracts", async () => {
  for (const example of ["triangle", "lever"]) {
    const plan = await input(example, "plan");
    validateContent(validatePlan(plan), await input(example, "content"));
  }
});

test("a geometrically connected lesson can be impossible after a mastery check", async () => {
  const plan = await input("lever", "plan");
  const route = plan.acts[0].beats.find(beat => beat.id === "route");
  route.ifMet = "move";
  route.ifMissing = "finish";
  assert.throws(() => validatePlan(plan), /unreachable with the available skill grants/);
});

test("rejects a wrong-answer detour that skips its checkpoint", async () => {
  const plan = await input("triangle", "plan");
  const remediation = plan.acts[0].beats.find(beat => beat.id === "remediation");
  remediation.next = "finish";
  assert.throws(() => validatePlan(plan), /incorrect-answer detour/);
});

test("rejects a goal between slider steps and a figure leaving the stage", async () => {
  const plan = await input("triangle", "plan");
  const content = await input("triangle", "content");
  Object.assign(content.beats.height.controls[0], { step: 7, initial: 1 });
  assert.throws(() => validateContent(validatePlan(plan), content), /goal is unreachable/);
  const clean = await input("triangle", "content");
  const outer = clean.figures.triangle.parts.find(part => part.id === "outer");
  outer.height.scale = 39;
  assert.throws(() => validateContent(validatePlan(plan), clean), /leave the viewBox/);
});

test("the CLI bundles local material and retains the last export on rejection", async () => {
  const folder = await mkdtemp(join(tmpdir(), "interactive-lesson-"));
  try {
    const sourceDir = join(folder, "lesson");
    await cp(new URL("../examples/lever/", import.meta.url), sourceDir, { recursive: true });
    const plan = join(sourceDir, "plan.json");
    const contentPath = join(sourceDir, "content.json");
    const output = join(folder, "lesson.html");
    const run = () => spawnSync(process.execPath, [build, "build", plan, contentPath, output], { encoding: "utf8" });

    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const accepted = await readFile(output, "utf8");
    assert.match(accepted, /lesson-figure-state/);
    assert.match(accepted, /杠杆与两侧砝码/);

    const figurePath = join(sourceDir, "lever.html");
    const figure = await readFile(figurePath, "utf8");
    const samePath = spawnSync(process.execPath, [build, "build", plan, contentPath, figurePath], { encoding: "utf8" });
    assert.equal(samePath.status, 1);
    assert.match(samePath.stderr, /overwrite a course asset/);
    assert.equal(await readFile(figurePath, "utf8"), figure);

    const content = await input("lever", "content");
    await writeFile(join(folder, "outside.html"), "<p>External file</p>");
    content.figures.lever.file = "../outside.html";
    await writeFile(contentPath, JSON.stringify(content));
    const rejected = run();
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /stay within the content directory/);
    assert.equal(await readFile(output, "utf8"), accepted);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
