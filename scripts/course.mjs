import { createHash } from "node:crypto";
import { readFile, readdir, realpath } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { compileLesson, writeHtml } from "./build.mjs";
import { validateContent, validatePlan } from "./validate.mjs";

const id = value => typeof value === "string" && /^[a-z][a-z0-9-]*$/.test(value);
const text = value => typeof value === "string" && value.trim() !== "";
const readJson = path => readFile(path, "utf8").then(JSON.parse);
const optional = (promise, fallback) => promise.catch(error => {
  if (error.code !== "ENOENT") throw error;
  return fallback;
});
const passed = report => report.issues.every(issue => issue.severity !== "error");
const reviewFiles = ["browser.mjs", "browser-reading.mjs", "browser-resources.mjs", "quality.mjs"];

async function readCourse(folder) {
  const root = await realpath(folder);
  const outline = await readJson(join(root, "course.json"));
  if (outline?.version !== 1 || !id(outline.id) ||
      ![outline.title, outline.summary, outline.language].every(text) ||
      !text(outline.tutor?.brief) || !text(outline.tutor?.fallback)) {
    throw new Error("course.json needs a version, course id, title, summary, language, and tutor brief and fallback");
  }
  const units = new Map();
  if (!Array.isArray(outline.sourceUnits)) throw new Error("course.sourceUnits must be an array");
  for (const unit of outline.sourceUnits) {
    if (!id(unit?.id) || units.has(unit.id) || ![unit.source, unit.location, unit.topic].every(text)) {
      throw new Error("Each source unit needs a unique id, source, location, and topic");
    }
    units.set(unit.id, unit);
  }
  if (!Array.isArray(outline.chapters) || !outline.chapters.length) throw new Error("Provide at least one chapter");
  const chapterIds = new Set();
  const assigned = new Set();
  for (const chapter of outline.chapters) {
    if (!id(chapter?.id) || chapterIds.has(chapter.id) ||
        ![chapter.title, chapter.objective].every(text) || !Array.isArray(chapter.sourceUnitIds)) {
      throw new Error("Each chapter needs a unique id, title, objective, and sourceUnitIds");
    }
    chapterIds.add(chapter.id);
    for (const unit of chapter.sourceUnitIds) {
      if (!units.has(unit) || assigned.has(unit)) throw new Error(`Chapter ${chapter.id} references an unknown or already assigned source unit: ${unit}`);
      assigned.add(unit);
    }
  }
  const missing = [...units.keys()].filter(unit => !assigned.has(unit));
  if (missing.length) throw new Error(`Outline leaves source units unassigned: ${missing.join(", ")}`);
  return { root, outline, units };
}

async function readChapter({ root, outline }, chapter) {
  const folder = join(root, "chapters", chapter.id);
  const [plan, content] = await Promise.all(["plan", "content"].map(file =>
    optional(readJson(join(folder, file + ".json")), undefined)));
  if (plan === undefined || content === undefined) return null;
  const beats = validatePlan(plan);
  if (plan.id !== chapter.id || plan.language !== outline.language) {
    throw new Error("The chapter plan must match its outline id and teaching language");
  }
  const units = plan.sourceUnitIds ?? [];
  if (units.length !== chapter.sourceUnitIds.length || units.some(unit => !chapter.sourceUnitIds.includes(unit))) {
    throw new Error("The chapter plan must cover the source units assigned to it in the outline");
  }
  const localized = { ...content, labels: outline.labels, tutor: content?.tutor ?? outline.tutor };
  validateContent(beats, localized, plan);
  return { chapter, plan, content: localized };
}

async function reviewCandidate(course, record) {
  const { root, outline, units } = course;
  const { chapter, plan, content } = record;
  const [candidate, verifier] = await Promise.all([
    compileLesson(plan, content, { root, audit: true }),
    Promise.all(reviewFiles.map(file => readFile(new URL(file, import.meta.url), "utf8"))),
  ]);
  const hash = createHash("sha256").update(candidate.html).update(JSON.stringify({
    plan, chapter, terms: outline.terms, units: chapter.sourceUnitIds.map(unit => units.get(unit)), verifier,
  })).digest("hex");
  return { candidate, folder: join(root, ".course-review", chapter.id, hash) };
}

export async function courseStatus(folder) {
  const course = await readCourse(folder);
  const chapters = [];
  for (const chapter of course.outline.chapters) {
    let state;
    try {
      const record = await readChapter(course, chapter);
      if (!record) state = { status: "pending" };
      else {
        const { folder } = await reviewCandidate(course, record);
        const path = join(folder, "report.json");
        const report = await optional(readJson(path), null);
        if (report) state = { status: passed(report) ? "verified" : "failed", report: path };
        else {
          const prior = await optional(readdir(join(course.root, ".course-review", chapter.id)), []);
          state = { status: prior.length ? "changed" : "draft" };
        }
      }
    } catch (error) {
      state = { status: "invalid", message: error.message };
    }
    chapters.push({ ...chapter, ...state });
  }
  return { id: course.outline.id, chapters };
}

export async function reviewChapter(folder, chapterId) {
  const course = await readCourse(folder);
  const chapter = course.outline.chapters.find(chapter => chapter.id === chapterId);
  if (!chapter) throw new Error(`Unknown chapter: ${chapterId}`);
  const record = await readChapter(course, chapter);
  if (!record) throw new Error(`Chapter ${chapterId} needs both plan.json and content.json`);
  const { candidate, folder: review } = await reviewCandidate(course, record);
  const { verifyCompiledLesson } = await import("./browser.mjs");
  const report = await verifyCompiledLesson(candidate, record.plan, { screenshots: join(review, "storyboard") });
  const path = join(review, "report.json");
  const preview = join(review, "preview.html");
  await writeHtml(preview, candidate.html);
  await writeHtml(path, JSON.stringify(report, null, 2));
  return { chapter: chapterId, passed: passed(report), preview, report: path, issues: report.issues };
}

const chapterKey = chapter => key => `chapter-${chapter.id.length}-${chapter.id}-${key}`;

function assembleCourse(outline, records) {
  const plan = {
    version: outline.version,
    id: outline.id,
    title: outline.title,
    summary: outline.summary,
    language: outline.language,
    start: chapterKey(records[0].chapter)(records[0].plan.start),
    sourceUnitIds: outline.sourceUnits.map(unit => unit.id),
    objectives: [],
    acts: [],
  };
  const content = { beats: {}, figures: {}, labels: outline.labels, tutor: outline.tutor };
  for (const [index, record] of records.entries()) {
    const key = chapterKey(record.chapter);
    const following = records[index + 1];
    const nextChapter = following && chapterKey(following.chapter)(following.plan.start);
    plan.objectives.push(...record.plan.objectives.map(item => ({ ...item, id: key(item.id) })));
    for (const act of record.plan.acts) {
      const beats = act.beats.map(beat => {
        const entry = { ...beat, id: key(beat.id) };
        for (const field of ["next", "onWrong", "ifMet", "ifMissing", "skill", "misconception"]) {
          if (entry[field] !== undefined) entry[field] = key(entry[field]);
        }
        if (entry.grants) entry.grants = entry.grants.map(key);
        if (entry.misconceptions) {
          entry.misconceptions = Object.fromEntries(Object.entries(entry.misconceptions).map(([id, target]) => [key(id), key(target)]));
        }
        if (entry.type === "end" && nextChapter) Object.assign(entry, { type: "explain", next: nextChapter });
        return entry;
      });
      plan.acts.push({ ...act, id: key(act.id), objectiveIds: act.objectiveIds.map(key), beats });
    }
    for (const [id, beat] of Object.entries(record.content.beats)) {
      const entry = { ...beat };
      const fallback = record.content.tutor.fallback;
      if (entry.hint === undefined && fallback !== outline.tutor.fallback) entry.hint = fallback;
      if (entry.figure) entry.figure = { ...entry.figure, id: key(entry.figure.id) };
      if (entry.choices) {
        entry.choices = entry.choices.map(choice => choice.misconception ?
          { ...choice, misconception: key(choice.misconception) } : choice);
      }
      content.beats[key(id)] = entry;
    }
    for (const [id, figure] of Object.entries(record.content.figures)) content.figures[key(id)] = figure;
  }
  return { plan, content };
}

export async function buildCourse(folder, output, screenshots) {
  if (extname(output).toLowerCase() !== ".html") throw new Error("Choose an .html path for the standalone course");
  const course = await readCourse(folder);
  const records = [];
  for (const chapter of course.outline.chapters) {
    const record = await readChapter(course, chapter);
    if (!record) throw new Error(`Chapter ${chapter.id} needs both plan.json and content.json`);
    records.push(record);
  }
  const { plan, content } = assembleCourse(course.outline, records);
  const previousOutput = await optional(realpath(output), undefined);
  const options = { root: course.root, previousOutput };
  const candidate = await compileLesson(plan, content, { ...options, audit: true });
  const { verifyCompiledLesson } = await import("./browser.mjs");
  const report = await verifyCompiledLesson(candidate, plan, { screenshots });
  if (!passed(report)) return { passed: false, issues: report.issues };
  const published = await compileLesson(plan, content, options);
  if (JSON.stringify(published.course) !== JSON.stringify(candidate.course)) {
    throw new Error("Course assets changed during review. Build again to verify the latest copy.");
  }
  await writeHtml(output, published.html);
  return { passed: true, output: resolve(output), issues: report.issues };
}

if (import.meta.main) {
  const [mode, ...args] = process.argv.slice(2);
  try {
    let result;
    if (mode === "status" && args.length === 1) result = await courseStatus(...args);
    else if (mode === "review" && args.length === 2) result = await reviewChapter(...args);
    else if (mode === "build" && [2, 3].includes(args.length)) result = await buildCourse(...args);
    else throw new Error("Usage: node scripts/course.mjs status folder | review folder chapter-id | build folder lesson.html [storyboard]");
    console.log(JSON.stringify(result, null, 2));
    if (result.passed === false || result.chapters?.some(chapter => ["invalid", "failed"].includes(chapter.status))) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
