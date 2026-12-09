import { readFile, writeFile, mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { compileLesson, renderLessonDocument } from "./build.mjs";
import { finding, goalEventsFor, inspectLesson, samplesFor } from "./quality.mjs";
import { figurePose, UI_TEXT } from "./runtime.mjs";

const sizes = [{ width: 1280, height: 800 }, { width: 390, height: 760 }];

async function blankScreenshot(page, screenshot) {
  return page.evaluate(async encoded => {
    const image = new Image();
    image.src = "data:image/png;base64," + encoded;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const insetX = Math.ceil(image.width * 0.06);
    const insetY = Math.ceil(image.height * 0.06);
    const border = (insetY * image.width + insetX) * 4;
    const [red, green, blue] = pixels.subarray(border, border + 3);
    let changed = 0;
    let samples = 0;
    for (let y = insetY; y < image.height - insetY; y += 2) {
      for (let x = insetX; x < image.width - insetX; x += 2) {
        const index = (y * image.width + x) * 4;
        if (Math.abs(pixels[index] - red) + Math.abs(pixels[index + 1] - green) + Math.abs(pixels[index + 2] - blue) > 25) changed++;
        samples++;
      }
    }
    return changed < Math.max(8, samples * 0.001);
  }, screenshot.toString("base64"));
}

async function rendered(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

function figureLayout(hosted) {
  const area = hosted ? document.body : document.querySelector("#stage svg");
  if (!area) return { clipped: [], overlap: [], small: [] };
  const bounds = hosted ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : area.getBoundingClientRect();
  const labels = [];
  for (const label of area.querySelectorAll("text, [data-figure-label]")) {
    const name = label.textContent.trim().slice(0, 45);
    const style = getComputedStyle(label);
    const rect = label.getBoundingClientRect();
    if (!name || !rect.width || !rect.height || style.visibility === "hidden" || style.display === "none") continue;
    const reference = hosted ? label.closest("svg")?.getBoundingClientRect() : null;
    labels.push({ name, rect, reference });
  }
  const clipped = labels.filter(({ rect, reference }) => [bounds, reference].filter(Boolean).some(edge =>
    rect.left < edge.left - 1 || rect.top < edge.top - 1 || rect.right > edge.right + 1 || rect.bottom > edge.bottom + 1)).map(label => label.name);
  const overlap = [];
  for (const [index, { name, rect }] of labels.entries()) {
    for (const other of labels.slice(index + 1)) {
      const width = Math.min(rect.right, other.rect.right) - Math.max(rect.left, other.rect.left);
      const height = Math.min(rect.bottom, other.rect.bottom) - Math.max(rect.top, other.rect.top);
      if (width > 2 && height > Math.min(rect.height, other.rect.height) * 0.5) overlap.push(`${name} / ${other.name}`);
    }
  }
  const small = labels.filter(({ rect }) => rect.height < 10).map(label => label.name);
  return { clipped, overlap, small };
}

export async function verifyBrowser(html, course, plan, { screenshots, launchOptions = {} } = {}) {
  const folder = await mkdtemp(join(tmpdir(), "lesson-browser-"));
  const issues = [];
  const storyboard = [];
  let browser;
  try {
    if (screenshots) await mkdir(screenshots, { recursive: true });
    const file = join(folder, "candidate.html");
    await writeFile(file, html);
    browser = await chromium.launch({
      executablePath: process.env.LESSON_CHROMIUM || undefined,
      ...launchOptions,
    });
    const scopes = new Map(plan.acts.flatMap(act => act.beats.map(beat => [beat.id, act.id])));
    for (const viewport of sizes) {
      const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      await page.clock.setFixedTime(new Date("2026-01-01T00:00:00Z"));
      let current;
      const priorScenes = new Map();
      const report = (code, message, severity = "error", category = "visual") => {
        const beat = course.beats[current];
        const item = finding(category, code, severity, message, { beat: current, act: scopes.get(current), figure: category === "visual" ? beat?.figure?.id : undefined });
        if (!issues.some(prior => prior.code === code && prior.beat === item.beat && prior.message === message)) issues.push(item);
      };
      await page.route(/^https?:/, route => {
        report("EXTERNAL_REQUEST", "A self-contained lesson attempted to load an external resource");
        return route.abort();
      });
      page.on("pageerror", error => report("PAGE_ERROR", error.message));
      page.on("console", message => {
        if (message.type() === "error") report("CONSOLE_ERROR", message.text(), "warning");
      });
      await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
      for (const beat of Object.values(course.beats)) {
        if (beat.type === "branch") continue;
        current = beat.id;
        await page.evaluate(id => window.lessonAudit.enter(id), beat.id);
        if (beat.figure && course.figures[beat.figure.id].kind === "html") {
          await page.locator("#stage iframe").contentFrame().locator("body").waitFor({ state: "attached" });
        }
        await rendered(page);
        const layout = await page.evaluate(() => {
          const stage = document.getElementById("stage");
          const element = stage.firstElementChild;
          const box = element?.getBoundingClientRect();
          return {
            pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
            width: box?.width ?? 0,
            height: box?.height ?? 0,
            brokenImage: element?.tagName === "IMG" && (!element.complete || !element.naturalWidth),
          };
        });
        if (layout.pageOverflow) report("OVERFLOW", `Lesson overflows viewport ${viewport.width}×${viewport.height}`);
        let baseFigureBlank = false;
        async function checkLabels(category = "visual") {
          const result = course.figures[beat.figure.id].kind === "html" ?
            await page.frames().find(item => item.parentFrame() === page.mainFrame()).evaluate(figureLayout, true) :
            await page.evaluate(figureLayout, false);
          for (const name of result.clipped) report("LABEL_CLIPPED", `Figure label is clipped: ${name}`, "error", category);
          for (const names of result.overlap) report("LABEL_OVERLAP", `Figure labels overlap: ${names}`, "warning", category);
          for (const name of result.small) report("LABEL_SMALL", `Figure label is under 10px at this viewport: ${name}`, "warning", category);
        }
        if (beat.figure) {
          if (layout.width < 32 || layout.height < 24 || layout.brokenImage) {
            report("MISSING_FIGURE", "Figure is absent, unreadable, or clipped to a zero-sized area");
            continue;
          }
          const stage = page.locator("#stage");
          const figure = course.figures[beat.figure.id];
          const snapshot = () => stage.screenshot({ animations: "disabled", caret: "hide" });
          const setEvents = events => page.evaluate(({ beatId, events }) => {
            window.lessonAudit.enter(beatId);
            for (const event of events) window.lessonAudit.event(event);
          }, { beatId: beat.id, events });

          const initial = await snapshot();
          await checkLabels();
          baseFigureBlank = await blankScreenshot(page, initial);
          if (baseFigureBlank) report("BLANK_FIGURE", "Figure has no visible drawing");
          const examples = samplesFor(beat);
          const goals = goalEventsFor(beat);
          const poses = beat.auditPoses ?? [];
          const controlsWithEffect = new Set();
          const staticBaseline = (examples.length === 0 && poses.length === 0) || initial.equals(await snapshot());
          if (beat.auditPoses && staticBaseline && !baseFigureBlank) {
            const previousScenes = priorScenes.get(beat.figure.id) ?? [];
            const identical = previousScenes.find(previous => initial.equals(previous.image));
            if (identical) report("SCENES_LOOK_IDENTICAL", `Scenes ${identical.scene} and ${beat.figure.scene} draw the same figure`);
            priorScenes.set(beat.figure.id, [...previousScenes, { scene: beat.figure.scene, image: initial }]);
          }
          if (goals.length > 1) {
            await setEvents(goals);
            await rendered(page);
            const goalImage = await snapshot();
            await checkLabels();
            if (await blankScreenshot(page, goalImage)) report("BLANK_GOAL_STATE", "The figure is blank at the combined lesson goal");
          }
          const cases = [...examples, ...poses.map(pose => ({ pose }))];
          for (const [index, example] of cases.entries()) {
            await setEvents(example.pose ? [] : [example]);
            if (example.pose) await page.evaluate(pose => window.lessonAudit.pose(pose), example.pose);
            await rendered(page);
            const image = await snapshot();
            const visible = example.pose && figurePose(figure, beat.figure, {}, example.pose).parts;
            if ((!visible || visible.length > 0) && await blankScreenshot(page, image)) {
              report(example.pose ? "BLANK_POSE" : "BLANK_CONTROL_STATE",
                example.pose ? "A declared figure pose becomes blank" : `Figure is blank when ${example.control}=${example.value}`);
            }
            await checkLabels();
            if (example.pose && staticBaseline && !baseFigureBlank && image.equals(initial)) {
              const showsFewerParts = visible.length < figurePose(figure, beat.figure, {}).parts.length;
              const highlightsPart = example.pose.highlight?.length > 0 && example.pose.highlight.length < visible.length;
              if (showsFewerParts || highlightsPart) report("FIGURE_POSE_HAS_NO_EFFECT", "A declared layer or part highlight has no visible effect");
            }
            if (!example.pose && staticBaseline && !image.equals(initial)) controlsWithEffect.add(example.control);
            if (viewport === sizes[0] && screenshots) {
              const path = join(screenshots, `${beat.id}-control-${index + 1}.png`);
              await writeFile(path, image);
              storyboard.push({ beat: beat.id, figure: beat.figure.id, control: example.control, value: example.value, path });
            }
          }
          for (const control of beat.controls ?? []) {
            if (controlsWithEffect.has(control.id)) continue;
            if (!examples.some(example => example.control === control.id)) {
              report("CONTROL_WITHOUT_SAMPLE", `No playable sample supplied for ${control.id}`, "warning");
              continue;
            }
            const starters = examples.filter(example => example.control !== control.id &&
              ["toggle", "select"].includes(beat.controls.find(item => item.id === example.control).type));
            const contexts = [...(goals.length > 1 ? [goals] : []), ...starters.slice(0, 4).map(event => [event])];
            let uncertain = !staticBaseline || starters.length > 4;
            for (const context of contexts) {
              const initial = context.find(item => item.control === control.id)?.value ?? control.initial;
              const alternatives = [
                ...examples.filter(item => item.control === control.id && item.value !== initial),
                ...(initial !== control.initial ? [{ type: "control", control: control.id, value: control.initial }] : []),
              ];
              await setEvents(context);
              await rendered(page);
              const baseline = await snapshot();
              if (await blankScreenshot(page, baseline) || !baseline.equals(await snapshot())) {
                uncertain = true;
                continue;
              }
              for (const alternative of alternatives) {
                await setEvents([...context.filter(item => item.control !== control.id), alternative]);
                await rendered(page);
                const image = await snapshot();
                await checkLabels();
                if (await blankScreenshot(page, image)) {
                  report("BLANK_CONTROL_STATE", `Figure is blank when ${control.id}=${alternative.value} in a combined state`);
                } else if (!image.equals(baseline)) {
                  controlsWithEffect.add(control.id);
                }
              }
              if (controlsWithEffect.has(control.id)) break;
            }
            if (!controlsWithEffect.has(control.id)) {
              if (uncertain) report("CONTROL_EFFECT_UNVERIFIED", `Could not isolate the effect of control ${control.id}`, "warning");
              else report("CONTROL_HAS_NO_VISIBLE_EFFECT", `No visible change for control ${control.id}`);
            }
          }
          if (cases.length || goals.length > 1) {
            await setEvents([]);
            await rendered(page);
          }
        }
        if (beat.audio) {
          const audio = page.locator("#beat audio");
          await page.waitForFunction(() => {
            const element = document.querySelector("#beat audio");
            return Boolean(element && (Number.isFinite(element.duration) || element.error));
          }).catch(() => report("AUDIO_UNAVAILABLE", "Narration metadata did not load", "error", "mechanics"));
          const duration = await audio.evaluate(element => element.duration);
          if (!Number.isFinite(duration)) report("UNREADABLE_AUDIO", "Narration is unreadable", "error", "mechanics");
          if ((beat.cues ?? []).some(cue => cue.at > duration)) report("CUE_AFTER_AUDIO", "Narration cue runs after audio ends", "error", "mechanics");
        }
        if (viewport === sizes[0] && screenshots) {
          const path = join(screenshots, `${beat.id}.png`);
          await page.screenshot({ path, fullPage: true, animations: "disabled", caret: "hide" });
          storyboard.push({ beat: beat.id, figure: beat.figure?.id, path });
        }
        for (const cue of beat.cues ?? []) {
          await page.evaluate(at => window.lessonAudit.cue(at), cue.at);
          await rendered(page);
          const image = await page.locator("#stage").screenshot({ animations: "disabled", caret: "hide" });
          await checkLabels("mechanics");
          if (!baseFigureBlank && await blankScreenshot(page, image)) {
            report("BLANK_CUE", `Figure becomes blank at ${cue.at}s`, "error", "mechanics");
          }
          if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) {
            report("CUE_OVERFLOW", `Figure overflows the viewport at ${cue.at}s`, "error", "mechanics");
          }
          if (viewport === sizes[0] && screenshots) {
            const path = join(screenshots, `${beat.id}-at-${cue.at}.png`);
            await page.screenshot({ path, fullPage: true, animations: "disabled", caret: "hide" });
            storyboard.push({ beat: beat.id, figure: beat.figure?.id, cue: cue.at, path });
          }
        }
      }
      await page.close();
    }
  } finally {
    await browser?.close();
    await rm(folder, { recursive: true, force: true });
  }
  return { issues, storyboard };
}

export async function verifyFigureDrafts(figures, blueprint, { root, language }) {
  const beats = {};
  const selected = {};
  for (const [id, figure] of Object.entries(figures)) {
    const probes = blueprint[id].probes;
    if (!probes) continue;
    selected[id] = figure;
    Object.entries(probes).forEach(([scene, values], index) => {
      const beatId = `${id}-${index + 1}`;
      const layers = Object.keys(figure.layers ?? {});
      beats[beatId] = {
        id: beatId, type: "end", title: figure.title, text: "", figure: { id, scene, values },
        auditPoses: [
          ...layers.map(layer => ({ layers: { [layer]: false } })),
          ...figure.scenes[scene].map(part => ({ highlight: [part] })),
        ],
      };
    });
  }
  if (Object.keys(beats).length === 0) return [];
  const course = {
    id: "figure-drafts", language, title: "", tutor: { fallback: "" },
    labels: Object.fromEntries(Object.keys(UI_TEXT.en).map(key => [key, " "])),
    start: Object.keys(beats)[0], beats, figures: selected,
  };
  const candidate = await renderLessonDocument(structuredClone(course), { root, audit: true });
  return (await verifyBrowser(candidate.html, candidate.course, { acts: [] })).issues;
}

export async function verifyLesson(plan, content, { root, screenshots, ...options } = {}) {
  const candidate = await compileLesson(plan, content, { root, audit: true });
  const review = inspectLesson(candidate.course, plan);
  const browser = await verifyBrowser(candidate.html, candidate.course, plan, { screenshots, ...options });
  return { ...review, issues: [...review.issues, ...browser.issues], storyboard: browser.storyboard };
}

if (import.meta.main) {
  const [, , planName, contentName, screenshots] = process.argv;
  try {
    if (!planName || !contentName) throw new Error("Usage: node scripts/browser.mjs plan.json content.json [storyboard-directory]");
    const [plan, content] = await Promise.all([planName, contentName].map(path => readFile(path, "utf8").then(JSON.parse)));
    const report = await verifyLesson(plan, content, { root: dirname(resolve(contentName)), screenshots });
    console.log(JSON.stringify(report, null, 2));
    if (report.issues.some(issue => issue.severity === "error")) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
