import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { compileLesson } from "../scripts/build.mjs";
import { figureDocument } from "../scripts/figure.mjs";
import { verifyFigureDrafts, verifyLesson } from "../scripts/browser.mjs";
import { replayLesson } from "../scripts/runtime.mjs";

const fixtures = new URL("../examples/triangle/", import.meta.url);
const root = new URL(".", fixtures).pathname;
const fixture = async name => JSON.parse(await readFile(new URL(name + ".json", fixtures), "utf8"));
const french = {
  next: "Continuer", retry: "Voir l’indice", restart: "Recommencer", back: "Étape précédente",
  help: "Aide", right: "Bonne réponse", wrong: "Réessaie", ready: "Objectif atteint", waiting: "Ajuste la hauteur",
  ask: "Demander au tuteur", send: "Envoyer", busy: "En attente…", unavailable: "Le tuteur est indisponible.", close: "Fermer",
  observe: "Observer", explore: "Essayer", checkpoint: "Vérifier", remediate: "Autre méthode", recap: "À retenir",
  objectives: "Objectif", returnToQuestion: "Reprendre la question",
};

test("single-screen beats surface offscreen controls and answer feedback at the desktop viewport", async () => {
  const source = new URL("../examples/cross-product/", import.meta.url);
  const [plan, content] = await Promise.all(["plan", "content"].map(async name =>
    JSON.parse(await readFile(new URL(`${name}.json`, source), "utf8"))));
  for (const id of ["look", "compare-angles", "decide-direction"]) {
    plan.acts[0].beats.find(beat => beat.id === id).oneScreen = true;
  }
  const wrongChoice = content.beats["decide-direction"].choices[1];
  wrongChoice.feedback = Array(24).fill(wrongChoice.feedback).join("\n");
  const screenshots = await mkdtemp(join(tmpdir(), "lesson-one-screen-"));
  try {
    const report = await verifyLesson(plan, content, { root: source.pathname, screenshots });
    const findings = report.issues.filter(issue => issue.code === "ONE_SCREEN");
    assert.ok(findings.some(issue => issue.beat === "compare-angles" && issue.message.startsWith("On entry at 1280×720") &&
      issue.message.includes("scene controls and feedback")), JSON.stringify(findings));
    assert.deepEqual(findings.filter(issue => issue.beat !== "compare-angles").map(({ beat, message }) => [beat, message]), [
      ["decide-direction", "After answer 2 at 1280×720: scene controls and feedback, lesson navigation must fit without scrolling"],
    ]);
    const shot = report.storyboard.find(item => item.beat === "decide-direction" && item.answer === 2);
    const png = await readFile(shot.path);
    assert.equal(png.readUInt32BE(16), 1280);
    assert.equal(png.readUInt32BE(20), 720);
  } finally {
    await rm(screenshots, { recursive: true, force: true });
  }
});

test("single-screen checks include the navigation shown after entering through the lesson", async () => {
  const plan = {
    version: 1, id: "routed-scene", title: "Electromagnetism ".repeat(7).trim(), language: "en",
    summary: "Read a sequence of observations.", start: "intro",
    objectives: [{ id: "observe", text: "Identify a pattern in the observations." }],
    acts: [{ id: "lesson", objectiveIds: ["observe"], beats: [
      { id: "intro", type: "explain", intent: "Introduce the task", next: "scene" },
      { id: "scene", type: "explain", intent: "Read the observations", next: "end", oneScreen: true },
      { id: "end", type: "end", intent: "Summarize the pattern" },
    ] }],
  };
  const content = {
    tutor: { brief: "Guide the learner through the observations.", fallback: "Compare the observations in order." },
    figures: {},
    beats: {
      intro: { title: "Start reading", text: "Look for a trend across the observations." },
      scene: { title: "Read the observations", text: Array.from({ length: 16 }, (_, i) => `${i + 1}. Read this short line closely.`).join("\n") },
      end: { title: "Explain the pattern", text: "Use two observations in your explanation." },
    },
  };
  const report = await verifyLesson(plan, content, { root });
  assert.ok(report.issues.some(issue => issue.beat === "scene" && issue.code === "ONE_SCREEN" &&
    issue.message.includes("lesson navigation")), JSON.stringify(report.issues));
});

test("the offline verifier rejects a figure image until it is embedded", async () => {
  const folder = await mkdtemp(join(tmpdir(), "lesson-figure-resource-"));
  const plan = {
    version: 1, id: "read-diagram", title: "Compare diagrams", summary: "Inspect two views.", language: "en",
    start: "inspect", objectives: [{ id: "compare", text: "Compare the two views." }],
    acts: [{ id: "read", objectiveIds: ["compare"], beats: [
      { id: "inspect", type: "explain", intent: "Show the reference alongside the model", next: "finish" },
      { id: "finish", type: "end", intent: "Recall the difference" },
    ] }],
  };
  const content = {
    tutor: { brief: "Use the source and the model.", fallback: "Start by looking at their shapes." },
    figures: { comparison: { kind: "html", title: "Model and reference", file: "figure.html", controls: [], scenes: { view: ["model"] } } },
    beats: {
      inspect: { title: "Look at the shapes", text: "Compare the window in the model with the source.",
        figure: { id: "comparison", scene: "view" } },
      finish: { title: "Summarize", text: "Describe one visible difference." },
    },
  };
  const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54"><circle cx="48" cy="27" r="25" fill="#3a7480"/></svg>';
  const figure = url => `<main style="padding:2rem;background:white">
    <div id="model" style="width:12rem;height:5rem;background:#316b67"></div>
    <img src="${url}" alt="Source diagram" width="96" height="54">
  </main>`;
  try {
    await writeFile(join(folder, "reference.svg"), source);
    await writeFile(join(folder, "figure.html"), figure("./reference.svg"));
    const unbundled = await verifyLesson(plan, content, { root: folder });
    assert.ok(unbundled.issues.some(issue =>
      issue.code === "EXTERNAL_REQUEST" && issue.severity === "error" &&
      issue.beat === "inspect" && issue.message.includes("reference.svg")), JSON.stringify(unbundled.issues));

    const embedded = "data:image/svg+xml;base64," + Buffer.from(source).toString("base64");
    await writeFile(join(folder, "figure.html"), figure(embedded));
    const bundled = await verifyLesson(plan, content, { root: folder });
    assert.deepEqual(bundled.issues.filter(issue => issue.severity === "error"), []);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

function testAudio() {
  const data = Buffer.alloc(44 + 16000);
  data.write("RIFF", 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(16000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(16000, 40);
  return data;
}

async function translated() {
  const plan = await fixture("plan");
  const raw = await fixture("content");
  Object.assign(plan, {
    language: "fr", title: "L’aire d’un triangle", summary: "Comprendre la moitié d’un rectangle.",
    sourceUnitIds: ["area"],
  });
  plan.objectives[0].text = "Calculer l’aire du triangle";
  plan.acts[0].sourceUnitIds = ["area"];
  plan.acts[0].beats.forEach(beat => { beat.intent = "Étudier les dimensions du triangle."; });
  const texts = {
    intro: ["Observer le rectangle", "La diagonale partage le rectangle en deux triangles."],
    height: ["Régler la hauteur", "Déplace le curseur jusqu’à six centimètres."],
    check: ["Calculer l’aire", "La base mesure huit centimètres, la hauteur six."],
    remediation: ["Revoir la moitié", "Le triangle occupe une des deux moitiés du rectangle."],
    finish: ["Retenir la formule", "Multiplie la base par la hauteur puis divise par deux."],
  };
  for (const [id, [title, text]] of Object.entries(texts)) {
    Object.assign(raw.beats[id], { title, text });
    delete raw.beats[id].hint;
  }
  raw.beats.height.controls[0].label = "Hauteur";
  raw.beats.check.choices.forEach((choice, index) => {
    choice.feedback = ["C’est la moitié de quarante-huit.", "Ce résultat est l’aire du rectangle.", "Il faut multiplier la base et la hauteur."][index];
  });
  raw.figures.triangle.title = "Le triangle dans son rectangle";
  raw.figures.triangle.parts.find(part => part.id === "height-label").label = "h";
  raw.tutor = { brief: "Relie l’aire du triangle à la moitié du rectangle.", fallback: "Divise par deux après la multiplication." };
  raw.labels = french;
  return { plan, raw };
}

test("local narration captions and speed work through a localized checkpoint", { timeout: 40000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "lesson-local-captions-"));
  let browser;
  try {
    const { plan, raw } = await translated();
    const question = raw.beats.check;
    question.audio = "question.wav";
    question.captions = [{ start: 0, end: 0.75, text: "Quelle est l’aire de cette figure ?" }];
    await writeFile(join(folder, question.audio), testAudio());
    const { html } = await compileLesson(plan, raw, { root: folder });
    const output = join(folder, "lesson.html");
    await writeFile(output, html);
    browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(output).href);
    assert.equal(await page.locator("html").getAttribute("lang"), "fr");
    const next = page.getByRole("button", { name: "Continuer" });
    await next.click();
    const height = page.getByRole("slider", { name: "Hauteur" });
    await height.press("ArrowRight");
    await height.press("ArrowRight");
    await next.click();
    await page.locator(".narration-caption").waitFor({ state: "visible" });
    await page.locator("audio").evaluate(audio => { window.questionAudio = audio; });
    await page.getByRole("button", { name: "CC" }).click();
    assert.equal(await page.locator(".narration-caption").isVisible(), false);
    await page.getByLabel("×", { exact: true }).selectOption("1.5");
    assert.equal(await page.locator("audio").evaluate(audio => audio.playbackRate), 1.5);
    await page.getByRole("button", { name: "24 cm²" }).click();
    assert.ok(await page.evaluate(() => document.querySelector("audio") === window.questionAudio));
  } finally {
    await browser?.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test("the verifier detects repeated prose and preserves deterministic replay of a wrong-answer retry", { timeout: 40000 }, async () => {
  const plan = await fixture("plan");
  const content = await fixture("content");
  content.beats.remediation.text = content.beats.intro.text;
  const folder = await mkdtemp(join(tmpdir(), "lesson-cue-test-"));
  try {
    await writeFile(join(folder, "narration.wav"), testAudio());
    content.figures.triangle.layers = { drawing: content.figures.triangle.parts.map(part => part.id) };
    const label = content.figures.triangle.parts.find(part => part.type === "text");
    label.x = 499;
    label.label = "A label whose anchor fits but whose displayed words clip";
    content.beats.intro.audio = "narration.wav";
    content.beats.intro.cues = [{ at: 0.5, layers: { drawing: false } }];
    const report = await verifyLesson(plan, content, { root: folder });
    assert.ok(report.issues.some(issue => issue.code === "REPEATED_LINE" && issue.severity === "warning"));
    assert.ok(report.issues.some(issue => issue.code === "BLANK_CUE" && issue.category === "mechanics" && issue.beat === "intro"));
    assert.ok(report.issues.some(issue => issue.code === "LABEL_CLIPPED" && issue.severity === "error"));
    const { course } = await compileLesson(plan, content, { root: folder });
    const events = [
      { type: "advance" }, { type: "control", control: "height", value: 6 }, { type: "advance" },
      { type: "answer", index: 1 }, { type: "advance" }, { type: "advance" },
    ];
    assert.equal(replayLesson(course, events).current.id, "check");
    assert.equal(replayLesson(course, events).current.answer, null);
    assert.equal(replayLesson(course, [{ type: "advance" }, { type: "advance" }]), null);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("an embedded tutor passes language and observation to the host and applies allowed actions", { timeout: 40000 }, async () => {
  const { plan, raw } = await translated();
  plan.language = "fr-fr";
  const html = (await compileLesson(plan, raw, { root, tutorOrigin: "https://classroom.test" })).html;
  const host = await readFile(new URL("../scripts/tutor-host.mjs", import.meta.url), "utf8");
  const protocol = await readFile(new URL("../scripts/tutor-protocol.mjs", import.meta.url), "utf8");
  const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
  try {
    const page = await browser.newPage();
    page.on("pageerror", error => console.error("BROWSER ERROR", error.message));
    page.on("console", message => { if (message.type() === "error") console.error("CONSOLE ERROR", message.text()); });
    const response = `<!doctype html><iframe id="lesson" src="/lesson" sandbox="allow-scripts"></iframe>
      <script type="module">
      import { attachLessonTutor } from "/bridge";
      attachLessonTutor(document.querySelector("iframe"), {
        origin: "null", lessonId: "triangle-area", language: "fr-FR", brief: "Expliquer la hauteur.",
        ask: async request => {
          window.received = { protocol: request.protocol, language: request.language, observation: request.observation, refused: request.refused };
          if (request.question === "Attends") {
            return await new Promise(resolve => request.signal.addEventListener("abort", () => {
              window.cancelled = true;
              resolve({ text: "Périmé" });
            }));
          }
          if (request.question.startsWith("Pourquoi")) return { text: "Anciens conseils", commands: [
            { type: "set-control", control: "height", value: 6 }, { type: "revisit", beat: "finish" },
          ] };
          return { text: "Observe la hauteur du triangle.", commands: [
            { type: "set-control", control: "height", value: 6 }, { type: "focus", parts: ["triangle"] },
          ] };
        },
      });
      </script>`;
    await page.route("https://classroom.test/**", async route => {
      const path = new URL(route.request().url()).pathname;
      await route.fulfill(["/bridge", "/tutor-protocol.mjs"].includes(path) ? { contentType: "text/javascript", body: path === "/bridge" ? host : protocol } :
        { contentType: "text/html", body: path === "/lesson" ? html : response });
    });
    await page.goto("https://classroom.test/");
    const frame = page.frameLocator("#lesson");
    const next = frame.getByRole("button", { name: "Continuer" });
    await next.click();
    assert.equal(await next.isDisabled(), true);
    await frame.getByText("Demander au tuteur", { exact: true }).click();
    await frame.getByRole("textbox", { name: "Demander au tuteur" }).fill("Pourquoi la hauteur change-t-elle l’aire ?");
    await frame.getByRole("button", { name: "Envoyer" }).click();
    await frame.getByText("Le tuteur est indisponible.").waitFor();
    assert.equal(await next.isDisabled(), true);
    const received = await page.evaluate(() => window.received);
    assert.equal(received.protocol, "lesson-tutor/1");
    assert.equal(received.language, "fr-FR");
    assert.equal(received.observation.beatId, "height");
    assert.deepEqual(received.refused, []);
    await frame.getByRole("textbox", { name: "Demander au tuteur" }).fill("Peux-tu répéter ?");
    await frame.getByRole("button", { name: "Envoyer" }).click();
    await page.waitForFunction(() => window.received.refused.some(item => item.reason === "beat-not-visited"));
    await frame.getByText("Observe la hauteur du triangle.").waitFor();
    assert.equal(await next.isEnabled(), true);
    assert.equal(await frame.locator("[data-part=outer].dim").count(), 1);

    await frame.getByRole("textbox", { name: "Demander au tuteur" }).fill("Attends");
    await frame.getByRole("button", { name: "Envoyer" }).click();
    await frame.getByText("En attente…").waitFor();
    const height = frame.getByRole("slider", { name: "Hauteur" });
    await height.press("ArrowRight");
    await page.waitForFunction(() => window.cancelled === true);
    assert.equal(await height.inputValue(), "7");
    assert.equal(await next.isDisabled(), true);
    await height.press("ArrowLeft");
    await next.click();
    await frame.getByRole("textbox", { name: "Demander au tuteur" }).fill("Que dois-je calculer ?");
    await frame.getByRole("button", { name: "Envoyer" }).click();
    await page.waitForFunction(() => window.received.observation.beatId === "check");
    assert.equal(await frame.getByText("Périmé").count(), 0);
  } finally {
    await browser.close();
  }
});

test("the figure oracle exercises controls that only take effect in combination", { timeout: 120000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "lesson-combined-goal-"));
  try {
    const plan = await fixture("plan");
    const content = await fixture("content");
    const figure = content.figures.triangle;
    content.figures.triangle = { ...figure, kind: "html", file: "combined.html", controls: ["height", "show"] };
    delete content.figures.triangle.viewBox;
    delete content.figures.triangle.parts;
    const explore = plan.acts[0].beats.find(beat => beat.id === "height");
    explore.goal = { all: [{ control: "height", equals: 6 }, { control: "show", equals: true }] };
    content.beats.height.controls.push({ id: "show", label: "显示截面", type: "toggle", initial: false });
    for (const beat of Object.values(content.beats)) {
      if (beat.figure?.values) beat.figure.values.show = true;
    }

    const markup = blankHeight => figureDocument("2d", `<div style="display:flex">
      <svg viewBox="0 0 320 240" width="${blankHeight ? "100%" : "75%"}" height="100%"></svg>
      ${blankHeight ? "" : '<svg viewBox="0 0 100 240" width="25%" height="100%"><text x="15" y="100" font-size="20">图二</text></svg>'}</div>`, `function render(state, api) {
        const { height, show } = state.values;
        const svg = api.stage.querySelector("svg");
        svg.replaceChildren();
        if (show && height === ${blankHeight ?? "null"}) return;
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", "74");
        rect.setAttribute("y", "74");
        rect.setAttribute("height", "80");
        rect.setAttribute("width", show ? height * 18 : 26);
        rect.setAttribute("fill", "#11684c");
        svg.append(rect);
      }`);
    const combinedGoal = explore.goal;
    explore.goal = { control: "height", equals: 6 };
    await writeFile(join(folder, "combined.html"), markup());
    const available = await verifyLesson(plan, content, { root: folder });
    assert.ok(!available.issues.some(issue => issue.code === "CONTROL_HAS_NO_VISIBLE_EFFECT" || issue.code === "LABEL_CLIPPED"));
    await writeFile(join(folder, "combined.html"), markup(8));
    const extreme = await verifyLesson(plan, content, { root: folder });
    assert.ok(extreme.issues.some(issue => issue.code === "BLANK_CONTROL_STATE" && issue.beat === "height" && issue.message.includes("combined state")));
    explore.goal = combinedGoal;
    await writeFile(join(folder, "combined.html"), markup(6));
    const broken = await verifyLesson(plan, content, { root: folder });
    assert.ok(broken.issues.some(issue => issue.code === "BLANK_GOAL_STATE" && issue.beat === "height"));
    const scene = content.beats.intro.figure.scene;
    const draftIssues = await verifyFigureDrafts(content.figures, {
      triangle: { probes: { [scene]: { height: 6, show: true } } },
    }, { root: folder, language: plan.language });
    assert.ok(draftIssues.some(issue => issue.code === "BLANK_FIGURE"));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("an offline lesson supports graded written answers and ungraded reflections", { timeout: 90000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "lesson-written-response-"));
  const plan = {
    version: 1, id: "reading-a-source", language: "zh-Hans", title: "认识原始史料",
    summary: "从记录形成的时间判断材料类型。", start: "question",
    objectives: [{ id: "source-test", text: "区分当时的记录和后人的转述。" }],
    sourceUnitIds: ["ledger"],
    acts: [{ id: "evidence", objectiveIds: ["source-test"], sourceUnitIds: ["ledger"], beats: [
      { id: "question", type: "free-response", next: "perspective", onWrong: "hint", intent: "判断账本的材料类型。" },
      { id: "hint", type: "explain", next: "question", intent: "给出判断依据。" },
      { id: "perspective", type: "reflect", next: "limits", intent: "评价账本能提供的证据。" },
      { id: "limits", type: "explain", next: "finish", intent: "区分单一记录与普遍现象。" },
      { id: "finish", type: "end", intent: "回顾判断方法。" },
    ] }],
  };
  const content = { figures: {}, tutor: { brief: "判断材料类型需要追问其来源。", fallback: "先找材料的作者和形成时间。" }, beats: {
    question: { title: "账本属于哪类材料", text: "这本账记录的是账主当年的日常开支。请写出材料类型。", response: {
      label: "材料类型", values: ["原始史料"], samples: ["原始史料", "后人的转述"],
      correctFeedback: "它是在当时形成的记录。", wrongFeedback: "想一想是谁在什么时候写下这些内容。",
    } },
    hint: { title: "先看记录何时形成", text: "当事人在事件发生时写下账目，和后人整理账目是两件事。" },
    perspective: { title: "这本账能告诉我们什么", text: "写下能从账本推出的一项结论，再说明需要什么补充证据。", reflection: {
      label: "我的论证", review: "检查自己是否引用了具体账目，并说明了账本的局限。",
      sample: "我能知道账主买了什么，但要了解其他家庭的消费还需要看更多账本。",
    } },
    limits: { title: "一家的记录有边界", text: "一个家庭留下的消费记录，只能直接证明这个家庭的购买情况。" },
    finish: { title: "判断前先问两个问题", text: "找出记录人和成文时间，再判断材料与事件的关系。" },
  } };
  try {
    const { html } = await compileLesson(plan, content, { root: dir });
    const output = join(dir, "lesson.html");
    await writeFile(output, html);
    const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, offline: true });
      await page.goto(pathToFileURL(output).href);
      await page.getByLabel("材料类型").fill("原始史料");
      await page.getByRole("button", { name: "提交答案" }).click();
      await page.getByRole("button", { name: "继续", exact: true }).click();
      const answer = "账本记下了买米的记录。\n我还需要知道当时的米价。";
      await page.getByLabel("我的论证").fill(answer);
      await page.getByRole("button", { name: "提交答案" }).click();
      await page.getByText("检查自己是否引用了具体账目，并说明了账本的局限。").waitFor();
      assert.equal(await page.locator(".feedback strong").count(), 0);
      await page.getByRole("button", { name: "继续", exact: true }).click();
      await page.getByRole("heading", { name: "一家的记录有边界" }).waitFor();
      await page.reload();
      await page.getByRole("button", { name: "上一步" }).click();
      assert.equal(await page.getByLabel("我的论证").inputValue(), answer);
      await page.getByRole("button", { name: "继续", exact: true }).click();
      await page.getByRole("button", { name: "继续", exact: true }).click();
      await page.getByRole("heading", { name: "判断前先问两个问题" }).waitFor();
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
