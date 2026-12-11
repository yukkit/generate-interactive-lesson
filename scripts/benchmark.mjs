import { access, readFile, readdir } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyLesson } from "./browser.mjs";

const fixtures = fileURLToPath(new URL("../tests/fixtures/", import.meta.url));
const load = async (folder, name) => JSON.parse(await readFile(join(folder, name + ".json"), "utf8"));
const folders = process.argv.length > 2 ? process.argv.slice(2).map(folder => resolve(folder)) :
  (await readdir(fixtures, { withFileTypes: true }))
    .filter(entry => entry.isDirectory())
    .map(entry => join(fixtures, entry.name)).sort();
const cases = [];

for (const root of folders) {
  if (process.argv.length === 2) {
    try { await access(join(root,"plan.json")); }
    catch (error) { if (error.code === "ENOENT") continue; throw error; }
  }
  try {
    const [plan, content] = await Promise.all([load(root, "plan"), load(root, "content")]);
    const { issues, replay } = await verifyLesson(plan, content, { root });
    const gestures = Object.values(content.beats).flatMap(beat =>
      (beat.controls ?? []).filter(control => control.gesture).map(control => control.gesture.type));
    cases.push({
      id: plan.id,
      language: plan.language,
      pass: issues.every(issue => issue.severity !== "error"),
      gestures,
      canFinish: Boolean(replay),
      issues,
    });
  } catch (error) {
    cases.push({ id: basename(root), pass: false, error: error.message });
  }
}

console.log(JSON.stringify({ passed: cases.filter(item => item.pass).length, total: cases.length, cases }, null, 2));
if (cases.some(item => !item.pass)) process.exitCode = 1;
