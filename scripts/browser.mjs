import { readFile, writeFile, mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { compileLesson, renderLessonDocument } from "./build.mjs";
import { fitsViewport, readVisibleNumber } from "./browser-reading.mjs";
import { isOfflineResourceError, watchOfflineResources } from "./browser-resources.mjs";
import { finding, goalEventsFor, inspectLesson, samplesFor } from "./quality.mjs";
import { figurePose, UI_TEXT } from "./runtime.mjs";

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

async function performGesture(page, control, gesture) {
  const iframe = page.locator("#stage iframe");
  const target = iframe.contentFrame().locator(`[data-lesson-control="${control.id}"]`);
  const before = await page.evaluate(id => window.lessonAudit.snapshot().state.values[id], control.id);
  const options = { timeout: 3000 };
  switch (gesture.type) {
    case "click": await target.click(options); break;
    case "fill": await target.fill(gesture.value, options); break;
    case "choose": await target.selectOption(gesture.value, options); break;
    case "press": await target.press(gesture.key, options); break;
    case "hover":
      await page.locator("#beat-intro h2").hover(options);
      await target.hover(options);
      break;
    case "drag": {
      await target.scrollIntoViewIfNeeded(options);
      const [handle, frame] = await Promise.all([target.boundingBox(options), iframe.boundingBox(options)]);
      if (!handle || !frame) throw new Error("Drag handle is outside the drawing");
      const x = handle.x + handle.width / 2;
      const y = handle.y + handle.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      try {
        await page.mouse.move(x + gesture.by[0] * frame.width, y + gesture.by[1] * frame.height, { steps: 8 });
      } finally {
        await page.mouse.up();
      }
      break;
    }
  }
  await page.waitForFunction(({ id, before }) => window.lessonAudit.snapshot().state.values[id] !== before,
    { id: control.id, before }, options);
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

export async function verifyBrowser(html, course, plan, { screenshots, launchOptions = {}, entryPaths } = {}) {
  const folder = await mkdtemp(join(tmpdir(), "lesson-browser-"));
  const issues = [];
  const storyboard = [];
  const readings = [];
  const beats = Object.values(course.beats);
  const desktop = { width: 1280, height: beats.some(beat => beat.oneScreen) ? 720 : 800 };
  const sizes = [desktop, { width: 390, height: 760 }];
  let browser;
  try {
    if (screenshots) await mkdir(screenshots, { recursive: true });
    const file = join(folder, "candidate.html");
    const entry = pathToFileURL(file).href;
    await writeFile(file, html);
    browser = await chromium.launch({
      executablePath: process.env.LESSON_CHROMIUM || undefined,
      ...launchOptions,
    });
    const scopes = new Map(plan.acts.flatMap(act => act.beats.map(beat => [beat.id, act.id])));
    for (const viewport of sizes) {
      const page = await browser.newPage({ viewport, offline: true, reducedMotion: "reduce" });
      page.setDefaultTimeout(12000);
      await page.clock.setFixedTime(new Date("2026-01-01T00:00:00Z"));
      let current = course.start;
      const priorScenes = new Map();
      const isOneScreen = () => viewport === desktop && course.beats[current].oneScreen;
      async function saveFrame(filename, details, image) {
        if (!screenshots) return;
        const prefix = viewport === desktop ? "" : `${viewport.width}-`;
        const path = join(screenshots, prefix + filename);
        if (isOneScreen()) {
          await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
          await page.screenshot({ path, animations: "disabled", caret: "hide" });
        } else if (image) await writeFile(path, image);
        else await page.screenshot({ path, fullPage: true, animations: "disabled", caret: "hide" });
        storyboard.push({ ...details, viewport: viewport.width, path });
      }
      const report = (code, message, severity = "error", category = "visual", details = {}) => {
        const beat = course.beats[current];
        const item = finding(category, code, severity, message, {
          beat: current,
          act: scopes.get(current),
          figure: category === "visual" || code.startsWith("GESTURE_") ? beat?.figure?.id : undefined,
          ...details,
        });
        if (!issues.some(prior => prior.code === code && prior.beat === item.beat && prior.message === message)) issues.push(item);
      };
      watchOfflineResources(page, entry, message => report("EXTERNAL_REQUEST", message));
      page.on("pageerror", error => report("PAGE_ERROR", error.message));
      page.on("console", message => {
        if (message.type() === "error" && !isOfflineResourceError(message)) report("CONSOLE_ERROR", message.text(), "warning");
      });
      await page.goto(entry, { waitUntil: "domcontentloaded" });
      for (const beat of beats) {
        if (beat.type === "branch") continue;
        current = beat.id;
        const entry = isOneScreen() ? entryPaths?.get(beat.id) : undefined;
        const setEvents = (events = []) => page.evaluate(({ id, entry, events }) => {
          window.lessonAudit.enter(id, entry);
          for (const event of events) window.lessonAudit.event(event);
          return window.lessonAudit.snapshot();
        }, { id: beat.id, entry, events });
        await setEvents();
        const figure = beat.figure && course.figures[beat.figure.id];
        if (figure?.kind === "html") {
          const frame = page.locator("#stage iframe").contentFrame();
          if (figure.html.includes('data-lesson-rendered="false"')) {
            const epoch = await page.evaluate(() => window.lessonAudit.snapshot().figureEpoch);
            try {
              await frame.locator(`#diagram[data-lesson-rendered="${epoch}"]`).waitFor({ state: "attached", timeout: 3000 });
            } catch {
              report("FIGURE_NOT_RENDERED", "The figure did not finish its first render");
              continue;
            }
          } else {
            await frame.locator("body").waitFor({ state: "attached" });
          }
        } else if (figure?.kind === "image") {
          try {
            await page.locator("#stage img").evaluate(image => image.decode(), undefined, { timeout: 3000 });
          } catch {
            report("MISSING_FIGURE", "The source image could not be decoded");
            continue;
          }
        }
        await rendered(page);
        async function checkOneScreen(state) {
          if (!isOneScreen()) return;
          await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
          const required = [
            ["lesson header", page.locator(".lesson-top")],
            ["scene instructions", page.locator("#beat-intro")],
            ["scene controls and feedback", page.locator("#beat-actions")],
            ["lesson navigation", page.locator(".lesson-bottom")],
          ];
          if (beat.figure) required.push(["figure", page.locator("#visual")]);
          if (figure?.kind === "html") {
            const frame = page.locator("#stage iframe").contentFrame();
            for (const control of (beat.controls ?? []).filter(control => control.gesture)) {
              required.push([control.label, frame.locator(`[data-lesson-control="${control.id}"]`)]);
            }
          }
          const visibility = await Promise.all(required.map(([, locator]) => fitsViewport(locator)));
          const clipped = required.filter((_, index) => !visibility[index]).map(([name]) => name);
          if (clipped.length) report("ONE_SCREEN", `${state} at ${viewport.width}×${viewport.height}: ${clipped.join(", ")} must fit without scrolling`);
        }

        await checkOneScreen("On entry");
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
            await checkOneScreen("At the combined lesson goal");
            const goalImage = await snapshot();
            await checkLabels();
            if (await blankScreenshot(page, goalImage)) report("BLANK_GOAL_STATE", "The figure is blank at the combined lesson goal");
          }
          const cases = [...examples, ...poses.map(pose => ({ pose }))];
          for (const [index, example] of cases.entries()) {
            await setEvents(example.pose ? [] : [example]);
            if (example.pose) await page.evaluate(pose => window.lessonAudit.pose(pose), example.pose);
            await rendered(page);
            await checkOneScreen(example.pose ? `At figure pose ${index + 1}` : `At ${example.control}=${example.value}`);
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
              if (highlightsPart) report("FIGURE_POSE_HAS_NO_EFFECT", `Highlighting ${example.pose.highlight.join(", ")} has no visible effect`);
              else if (showsFewerParts) report("FIGURE_POSE_HAS_NO_EFFECT", `Changing layers ${Object.keys(example.pose.layers ?? {}).join(", ")} has no visible effect`);
            }
            if (!example.pose && staticBaseline && !image.equals(initial)) controlsWithEffect.add(example.control);
            await saveFrame(`${beat.id}.control-${index + 1}.png`, {
              beat: beat.id, figure: beat.figure.id, control: example.control, value: example.value,
            }, image);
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
          for (const check of beat.readingChecks ?? []) {
            const { state, figureEpoch } = await setEvents(Object.entries(check.settings)
              .map(([control, value]) => ({ type: "control", control, value })));
            let settled = true;
            if (figure.html.includes("dataset.lessonReadingState")) {
              const frame = page.frames().find(item => item.parentFrame() === page.mainFrame());
              const expected = JSON.stringify([figureEpoch, figurePose(figure, beat.figure, state.values).values]);
              settled = await frame.waitForFunction(value =>
                document.querySelector("[data-lesson-reading-state]")?.dataset.lessonReadingState === value,
              expected, { timeout: 3000 }).then(() => true, () => false);
            }
            await rendered(page);
            if (isOneScreen()) await checkOneScreen(`At reading ${check.reading} settings ${JSON.stringify(check.settings)}`);
            else await stage.scrollIntoViewIfNeeded();
            const reading = page.locator("#stage iframe").contentFrame().locator(`[data-lesson-reading="${check.reading}"]`);
            const { text, actual } = settled ? await readVisibleNumber(reading) : { text: "", actual: null };
            const pass = Number.isFinite(actual) && actual >= check.between[0] && actual <= check.between[1];
            readings.push({ beat: beat.id, viewport: viewport.width, ...check, actual, pass });
            if (!pass) {
              const observed = settled ? text || "no visible numeric value" : "no completed render for these settings";
              report("READING_CHECK", `Reading ${check.reading} at ${JSON.stringify(check.settings)} must be in [${check.between.join(", ")}]; got ${observed}`);
            }
          }
          if (cases.length || goals.length > 1 || beat.readingChecks?.length) {
            await setEvents([]);
            await rendered(page);
          }
          for (const control of (beat.controls ?? []).filter(item => item.gesture)) {
            try {
              await performGesture(page, control, control.gesture);
              await checkOneScreen(`After using ${control.label}`);
            } catch (error) {
              report("GESTURE_NOT_REGISTERED", `The ${control.gesture.type} on ${control.id} did not update the live course: ${error.message.split("\n")[0]}`,
                "error", "mechanics", { control: control.id, gesture: control.gesture });
            }
            await setEvents([]);
            await rendered(page);
          }
          const goalFigureControls = goals.map(goal => beat.controls?.find(control => control.id === goal.control))
            .filter(control => control?.gesture);
          if (goalFigureControls.length) {
            const goalGestures = beat.goalGestures ?? goalFigureControls.map(control => ({ control: control.id, gesture: control.gesture }));
            try {
              for (const event of goals.filter(goal => !goalFigureControls.some(control => control.id === goal.control))) {
                const input = page.locator(`#control-${event.control}`);
                const control = beat.controls.find(item => item.id === event.control);
                if (control.type === "select") await input.selectOption(event.value);
                else if (control.type === "toggle") await input.setChecked(event.value);
                else await input.fill(String(event.value));
              }
              const reached = page.locator("#beat-actions .goal.reached");
              for (const entry of goalGestures) {
                if (await reached.count()) break;
                await performGesture(page, beat.controls.find(control => control.id === entry.control), entry.gesture);
              }
              if (!await reached.count()) throw new Error("Continue is still disabled");
              await checkOneScreen("After reaching the lesson goal");
            } catch (error) {
              report("GESTURE_GOAL_UNREACHABLE", `Could not reach the goal using the authored actions: ${error.message.split("\n")[0]}`,
                "error", "mechanics", { goal: beat.goal, goalGestures });
            }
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
          if (beat.captions?.at(-1)?.end > duration + .05) report("CAPTION_AFTER_AUDIO", "Caption runs after audio ends", "error", "mechanics");
        }
        await saveFrame(`${beat.id}.png`, { beat: beat.id, figure: beat.figure?.id });
        for (const cue of beat.cues ?? []) {
          await page.evaluate(at => window.lessonAudit.cue(at), cue.at);
          await rendered(page);
          await checkOneScreen(`At narration cue ${cue.at}s`);
          const image = await page.locator("#stage").screenshot({ animations: "disabled", caret: "hide" });
          await checkLabels("mechanics");
          if (!baseFigureBlank && await blankScreenshot(page, image)) {
            report("BLANK_CUE", `Figure becomes blank at ${cue.at}s`, "error", "mechanics");
          }
          if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) {
            report("CUE_OVERFLOW", `Figure overflows the viewport at ${cue.at}s`, "error", "mechanics");
          }
          await saveFrame(`${beat.id}.at-${cue.at}.png`, { beat: beat.id, figure: beat.figure?.id, cue: cue.at });
        }
        if (isOneScreen()) {
          const answers = beat.type === "mcq" ? beat.choices.map((_, index) => ({ index })) :
            beat.type === "free-response" ? beat.response.samples.map(value => ({ value })) :
            beat.type === "reflect" ? [{ value: beat.reflection.sample }] : [];
          for (const [index, answer] of answers.entries()) {
            await setEvents([{ type: "answer", ...answer }]);
            await rendered(page);
            await checkOneScreen(`After answer ${index + 1}`);
            await saveFrame(`${beat.id}.answer-${index + 1}.png`, { beat: beat.id, answer: index + 1 });
          }
        }
      }
      await page.close();
    }
  } finally {
    await browser?.close();
    await rm(folder, { recursive: true, force: true });
  }
  return { issues, storyboard, readings };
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

export async function verifyCompiledLesson(candidate, plan, options) {
  const entryPaths = new Map();
  const review = inspectLesson(candidate.course, plan, entryPaths);
  const browser = await verifyBrowser(candidate.html, candidate.course, plan, { ...options, entryPaths });
  return { ...review, ...browser, issues: [...review.issues, ...browser.issues] };
}

export async function verifyLesson(plan, content, { root, ...options } = {}) {
  const candidate = await compileLesson(plan, content, { root, audit: true });
  return verifyCompiledLesson(candidate, plan, options);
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
