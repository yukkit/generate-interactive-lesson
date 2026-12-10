import assert from "node:assert/strict";
import test from "node:test";
import { evaluateExpression } from "../scripts/expression.mjs";
import { activeCourse, atGoal, controlAccepts, figurePose, replayLesson, startSession, targetValue, transition } from "../scripts/runtime.mjs";

test("learner formula controls use bounded mathematical expressions", () => {
  assert.equal(evaluateExpression("-2^2 + sqrt(9) + 2*x", { x: 2 }), 3);
  assert.equal(evaluateExpression("2^3^2"), 512);
  assert.throws(() => evaluateExpression("globalThis"), /Unknown/);
  assert.throws(() => evaluateExpression("1/0"), /finite/);
  assert.throws(() => evaluateExpression("1/(1/x)", { x: 0 }), /finite/);
  const control = { id: "formula", type: "text", maxLength: 20 };
  assert.ok(controlAccepts(control, "2*x"));
  assert.ok(atGoal({ controls: [control], goal: { control: "formula", equals: "2*x" } }, { values: { formula: " 2*x " } }));
});

test("replay records the wrong-answer branch and clears the misconception on mastery", () => {
  const course = {
    start: "check",
    beats: {
      check: { id: "check", type: "mcq", choices: [{ correct: false, misconception: "height" }, { correct: true }], onWrong: "hint", misconceptions: { height: "route" }, next: "end" },
      route: { id: "route", type: "branch", misconception: "height", ifMet: "explain", ifMissing: "hint" },
      hint: { id: "hint", type: "explain", next: "check" },
      explain: { id: "explain", type: "explain", next: "check" },
      end: { id: "end", type: "end" },
    },
  };
  const attempt = [{ type: "answer", index: 0 }, { type: "advance" }];
  assert.equal(replayLesson(course, attempt).current.id, "explain");
  const finish = [...attempt, { type: "advance" }, { type: "answer", index: 1 }, { type: "advance" }];
  const replay = replayLesson(course, finish);
  assert.equal(replay.current.id, "end");
  assert.deepEqual(replay.current.misconceptions, []);
  assert.equal(replayLesson(course, [{ type: "revisit", beat: "end" }]), null);
});

test("fixed and timed figure poses reveal layers and constrain highlighted parts", () => {
  const figure = { scenes: { first: ["base", "height"] }, layers: { measure: ["height"] } };
  const pose = { scene: "first", layers: { measure: false }, values: { height: 2 } };
  assert.deepEqual(figurePose(figure, pose, {}).parts, ["base"]);
  const shown = figurePose(figure, pose, { height: 4 }, { layers: { measure: true }, highlight: ["height"] });
  assert.deepEqual(shown.parts, ["base", "height"]);
  assert.deepEqual(shown.highlight, ["height"]);
  assert.equal(shown.values.height, 4);
});


test("a demonstration can gate on several controls and an inclusive range", () => {
  const controls = [
    { id: "height", type: "range", min: 0, max: 10, step: 1, initial: 0 },
    { id: "show", type: "toggle", initial: false },
  ];
  const condition = { control: "height", between: [4, 6] };
  const goal = { all: [condition, { control: "show", equals: true }] };
  assert.equal(targetValue(condition, controls[0]), 4);
  assert.equal(targetValue({ control: "height", between: [4.1, 4.9] }, controls[0]), undefined);
  assert.equal(atGoal({ controls, goal }, { values: { height: 5, show: true } }), true);
  assert.equal(atGoal({ controls, goal }, { values: { height: 5, show: false } }), false);
  const decimal = { ...controls[0], min: 0.1, max: 0.5, step: 0.1, initial: 0.1 };
  const exact = { control: "height", between: [0.3, 0.3] };
  assert.ok(targetValue(exact, decimal) !== undefined);
  assert.ok(atGoal({ controls: [decimal], goal: exact }, { values: { height: 0.3 } }));
});

test("a calculated target accepts different settings and rejects an undefined result", () => {
  const controls = [
    { id: "slit-gap", type: "range", min: 0, max: 0.6, step: 0.05 },
    { id: "screen-distance", type: "range", min: 1, max: 5, step: 0.5 },
  ];
  const goal = {
    expression: "0.6 * D / d",
    variables: { D: "screen-distance", d: "slit-gap" },
    between: [5.95, 6.05],
    sample: { "slit-gap": 0.4, "screen-distance": 4 },
  };
  const reached = (gap, distance) => atGoal({ goal, controls }, {
    values: { "slit-gap": gap, "screen-distance": distance },
  });
  assert.ok(reached(0.2, 2));
  assert.ok(reached(0.4, 4));
  assert.equal(reached(0.3, 2), false);
  assert.equal(reached(0, 2), false);
});

test("calculated targets treat slider step values and range boundaries consistently", () => {
  const controls = [{ id: "gap", type: "range", min: 0.2, max: 0.6, step: 0.05 }];
  const sampled = 0.2 + 2 * 0.05;
  const goal = { expression: "x", variables: { x: "gap" }, between: [sampled, sampled], sample: { gap: sampled } };
  const state = { values: { gap: 0.3 } };
  assert.ok(atGoal({ goal, controls }, state));
  assert.ok(atGoal({ goal: { ...goal, between: [0.3, 0.3] }, controls }, state));
  assert.equal(atGoal({ goal, controls }, { values: { gap: 0.35 } }), false);
});

test("a tutor turn inserts explanatory beats and replays only an accepted batch", () => {
  const course = {
    start: "intro", figures: {},
    beats: {
      intro: { id: "intro", type: "explain", next: "finish", title: "Intro" },
      finish: { id: "finish", type: "end", title: "Finish" },
    },
  };
  const initial = startSession(course);
  const patch = { type: "patch-beat", beat: "intro", patch: { title: "New title" } };
  const impossible = { type: "set-next", beat: "intro", next: "intro" };
  assert.equal(transition(course, initial, { type: "tutor", commands: [patch, impossible] }), null);
  assert.equal(activeCourse(course, initial).beats.intro.title, "Intro");
  const event = { type: "tutor", commands: [patch,
    { type: "add-beat", id: "detour", after: "intro", title: "Tip", text: "Compare equal sides." },
    { type: "jump", beat: "detour" },
  ] };
  const session = transition(course, initial, event);
  assert.equal(session.current.id, "detour");
  assert.equal(activeCourse(course, session).beats.intro.title, "New title");
  assert.equal(transition(course, session, { type: "tutor", commands: [
    { type: "set-next", beat: "detour", next: "intro" },
  ] }), null);
  assert.equal(replayLesson(course, [event, { type: "advance" }]).current.id, "finish");
  assert.equal(activeCourse(course, transition(course, session, { type: "restart" })).beats.detour, undefined);
});
