import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { compileLesson } from "../scripts/build.mjs";
import { generateLesson } from "../scripts/generate.mjs";
import { verifyLesson } from "../scripts/browser.mjs";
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

test("a published lesson preserves the requested language and repairs only the blank figure", { timeout: 90000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "generate-lesson-test-"));
  try {
    const { plan, raw } = await translated();
    const figure = raw.figures.triangle;
    plan.acts[0].beats[0].autoAdvance = "audio";
    raw.beats.intro.narration = "Voici la diagonale du rectangle.";
    raw.beats.check.narration = "Quelle est l’aire de cette figure ?";
    raw.beats.intro.cues = [{ at: 0.25, anchor: "diagonale", highlight: ["triangle"] }];
    const calls = [];
    let generated = 0;
    let narrationCalls = 0;
    const adapter = {
      async narrate({ language, text, cues }) {
        assert.equal(language, "fr");
        assert.match(text, /rectangle|aire/);
        narrationCalls++;
        return { data: testAudio(), extension: "wav", cues };
      },
      async generate(call) {
        calls.push(call);
        assert.equal(call.language, "fr");
        assert.match(call.instructions, /must use fr/);
        switch (call.stage) {
          case "planner": return { plan };
          case "tutor": return { tutor: raw.tutor, labels: raw.labels };
          case "figure-planner": return { figures: { triangle: { ...figure, dimension: "3d", probes: { triangle: { height: 4 }, rectangle: { height: 6 } } } } };
          case "figure-writer": {
            const bad = ++generated === 1;
            return { figures: { triangle: {
              body: '<svg viewBox="0 0 640 450" aria-label="Triangle"></svg>',
              code: bad ? 'function render() {}' : `function render(state, api) {
                const svg = api.stage.querySelector("svg");
                svg.replaceChildren();
                const polygon = api.svg("polygon");
                const points = [[-4,-3,0],[4,-3,0],[-4,state.values.height-3,0]].map(p => api.project(...p).join(","));
                polygon.setAttribute("points", points.join(" "));
                polygon.setAttribute("fill", "#14734d");
                for (const [index, id] of state.parts.entries()) {
                  const part = id === "triangle" ? polygon : api.svg("circle");
                  if (part !== polygon) {
                    part.setAttribute("cx", 180 + 34 * index);
                    part.setAttribute("cy", 260);
                    part.setAttribute("r", 8);
                    part.setAttribute("fill", "#8a6230");
                  }
                  part.setAttribute("opacity", state.highlight.length && !state.highlight.includes(id) ? ".3" : "1");
                  svg.append(part);
                }
              }`,
            } } };
          }
          case "act-writer": return { beats: raw.beats };
          case "figure-critic":
            assert.ok(call.images.length >= 5);
            assert.ok(call.images.some(frame => frame.role === "storyboard" && frame.figure === "triangle" && frame.control === "height"));
            return { pass: true, issues: [] };
          case "editor": return { edits: [] };
          case "reviewer":
            assert.ok(call.images.length >= 5);
            return { edits: [] };
          default: throw new Error(call.stage);
        }
      },
    };
    const output = join(dir, "lesson");
    const result = await generateLesson({
      request: { language: "fr", objective: "Comprendre l’aire", narration: true, source: [{ id: "area", text: "Un triangle occupe la moitié du rectangle." }] },
      output,
      adapter,
    });
    assert.equal(generated, 2);
    assert.equal(narrationCalls, 2);
    assert.equal(calls.filter(call => call.stage === "act-writer").length, 1);
    assert.ok(calls.findLast(call => call.stage === "figure-writer").failures.some(issue => issue.code === "BLANK_FIGURE"));
    assert.match(await readFile(result.output, "utf8"), /Demander au tuteur/);
    const written = JSON.parse(await readFile(join(output, "validation.json"), "utf8"));
    assert.ok(written.replay.length);
    assert.ok(written.storyboard.length >= 5);
    assert.ok((await stat(result.report.storyboard[0].path)).isFile());

    const browser = await chromium.launch({ executablePath: process.env.LESSON_CHROMIUM || undefined });
    try {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(result.output).href);
      assert.equal(await page.locator("html").getAttribute("lang"), "fr");
      assert.equal(await page.frameLocator("#stage iframe").locator("html").getAttribute("lang"), "fr");
      const next = page.getByRole("button", { name: "Continuer" });
      await next.click();
      const height = page.getByRole("slider", { name: "Hauteur" });
      await height.press("ArrowRight");
      await height.press("ArrowRight");
      await next.click();
      await page.locator("audio").evaluate(audio => { window.questionAudio = audio; });
      await page.getByRole("button", { name: "24 cm²" }).click();
      assert.ok(await page.evaluate(() => document.querySelector("audio") === window.questionAudio));
    } finally {
      await browser.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the verifier rejects repeated prose and preserves deterministic replay of a wrong-answer retry", { timeout: 40000 }, async () => {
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
    assert.ok(report.issues.some(issue => issue.code === "REPEATED_LINE" && issue.severity === "error"));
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
          window.received = { language: request.language, observation: request.observation, refused: request.refused };
          if (request.question === "Attends") {
            return await new Promise(resolve => request.signal.addEventListener("abort", () => {
              window.cancelled = true;
              resolve({ text: "Périmé" });
            }));
          }
          return { text: "Observe la hauteur du triangle.", commands: [
            { type: "revisit", beat: "finish" }, { type: "set-control", control: "height", value: 6 },
            { type: "focus", parts: ["triangle"] },
          ] };
        },
      });
      </script>`;
    await page.route("https://classroom.test/**", async route => {
      const path = new URL(route.request().url()).pathname;
      await route.fulfill(path === "/bridge" ? { contentType: "text/javascript", body: host } :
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
    await frame.getByText("Observe la hauteur du triangle.").waitFor({ timeout: 4500 }).catch(async error => {
      console.error("HOST", await page.evaluate(() => ({ received: window.received, origin: window.origin })));
      console.error("PLAYER", await frame.locator("#live-tutor").innerText());
      throw error;
    });
    assert.equal(await next.isEnabled(), true);
    const received = await page.evaluate(() => window.received);
    assert.equal(received.language, "fr-FR");
    assert.equal(received.observation.beatId, "height");
    assert.deepEqual(received.refused, []);
    await frame.getByRole("textbox", { name: "Demander au tuteur" }).fill("Peux-tu répéter ?");
    await frame.getByRole("button", { name: "Envoyer" }).click();
    await page.waitForFunction(() => window.received.refused.some(item => item.reason === "beat-not-visited"));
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

test("the figure oracle exercises controls that only take effect in combination", { timeout: 35000 }, async () => {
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

    const markup = blankHeight => `<div style="display:flex">
      <svg viewBox="0 0 320 240" width="${blankHeight ? "100%" : "75%"}" height="100%"></svg>
      ${blankHeight ? "" : '<svg viewBox="0 0 100 240" width="25%" height="100%"><text x="15" y="100" font-size="20">图二</text></svg>'}</div>
      <script>
      addEventListener("message", event => {
        if (event.data?.type !== "lesson-figure-state") return;
        const { height, show } = event.data.values;
        const svg = document.querySelector("svg");
        svg.replaceChildren();
        if (show && height === ${blankHeight ?? "null"}) return;
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", "74");
        rect.setAttribute("y", "74");
        rect.setAttribute("height", "80");
        rect.setAttribute("width", show ? height * 18 : 26);
        rect.setAttribute("fill", "#11684c");
        svg.append(rect);
      });
      </script>`;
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
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
