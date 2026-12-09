import { nextTargets } from "./lesson.ts";
import { atGoal, builtInLocale, controlAccepts, figurePose, goalConditions, REQUIRED_LABELS, targetValue, UI_TEXT } from "./runtime.mjs";

const ID = /^[a-z][a-z0-9-]*$/;
const BEATS = {
  explain: ["next", "autoAdvance"],
  explore: ["next", "goal"],
  mcq: ["next", "onWrong", "grants", "misconceptions"],
  branch: ["skill", "misconception", "ifMet", "ifMissing"],
  end: [],
};
const SHAPES = {
  line: ["x1", "y1", "x2", "y2"],
  rect: ["x", "y", "width", "height"],
  circle: ["cx", "cy", "r"],
  polygon: ["points"],
  text: ["x", "y", "label"],
};
const TEXT_FIELDS = ["title", "text", "hint", "figure", "audio", "narration", "cues"];
const has = (object, key) => Object.hasOwn(object, key);
const nonempty = value => typeof value === "string" && Boolean(value.trim());
const validId = value => typeof value === "string" && ID.test(value);
const numericRange = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && value[0] <= value[1];

export class LessonValidationError extends Error {
  constructor(location, message) {
    super(`${location}: ${message}`);
    this.location = location;
  }
}

function requireValue(ok, where, message) {
  if (!ok) throw new LessonValidationError(where, message);
}

function object(value, where, allowed) {
  requireValue(value && typeof value === "object" && !Array.isArray(value), where, "expected an object");
  if (allowed) {
    for (const key of Object.keys(value)) requireValue(allowed.includes(key), where, `unexpected field "${key}"`);
  }
}

function array(value, where, check, message, minimum = 0) {
  requireValue(Array.isArray(value) && value.length >= minimum && value.every(check), where, message);
}

function unique(values, where) {
  requireValue(values.length === new Set(values).size, where, "identifiers must be unique");
}

function validateGoal(goal, at) {
  object(goal, at);
  if (has(goal, "expression")) {
    object(goal, at, ["expression", "variables", "between", "sample"]);
    requireValue(nonempty(goal.expression) && goal.expression.length <= 200 && numericRange(goal.between),
      at, "a calculated goal needs an expression and an inclusive numeric range");
    object(goal.variables, at + ".variables");
    const bindings = Object.entries(goal.variables);
    requireValue(bindings.length && bindings.every(([name, control]) => /^[a-z]+$/i.test(name) && validId(control)),
      at + ".variables", "bind letter-only variable names to controls");
    const controls = [...new Set(Object.values(goal.variables))];
    object(goal.sample, at + ".sample", controls);
    requireValue(controls.every(control => has(goal.sample, control) && Number.isFinite(goal.sample[control])),
      at + ".sample", "give a finite number for each bound control");
    return;
  }
  if (goal.all !== undefined) {
    object(goal, at, ["all"]);
    array(goal.all, at, item => item && validId(item.control), "provide at least one named goal condition", 1);
  }
  const conditions = goalConditions(goal);
  for (const condition of conditions) {
    object(condition, at, ["control", "equals", "between"]);
    const range = condition.between;
    const valid = range === undefined ?
      Number.isFinite(condition.equals) || typeof condition.equals === "boolean" || nonempty(condition.equals) :
      condition.equals === undefined && numericRange(range);
    requireValue(validId(condition.control) && valid, at, "goal needs a control plus an equality or numeric range");
  }
  unique(conditions.map(condition => condition.control), at);
}

function visit(start, next) {
  const seen = new Set();
  const pending = [start];
  while (pending.length) {
    const id = pending.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    pending.push(...next(id));
  }
  return seen;
}

function validateMasteryRoutes(start, beats, content) {
  const guards = [...beats.values()].filter(beat => beat.type === "branch");
  const skills = [...new Set(guards.map(beat => beat.skill ? "skill:" + beat.skill : "wrong:" + beat.misconception))];
  const masks = new Map(skills.map((skill, index) => [skill, 1n << BigInt(index)]));
  const states = new Map();
  const queue = [];
  const endings = [];
  const detours = new Map();
  function enter(id, earned, previous) {
    const key = id + ":" + earned;
    let state = states.get(key);
    if (!state) {
      requireValue(states.size < 20000, "plan", "too many distinct mastery states; simplify the skill branches");
      state = { key, id, earned, incoming: [], outgoing: [] };
      states.set(key, state);
      queue.push(state);
    }
    if (previous) {
      state.incoming.push(previous);
      states.get(previous).outgoing.push(key);
    }
    return key;
  }
  enter(start, 0n);
  for (let index = 0; index < queue.length; index++) {
    const { key, id, earned } = queue[index];
    const beat = beats.get(id);
    switch (beat.type) {
      case "end":
        endings.push(key);
        break;
      case "mcq": {
        const grants = (beat.grants ?? []).reduce((bits, skill) => bits | (masks.get("skill:" + skill) ?? 0n), earned);
        const wrong = Object.entries(beat.misconceptions ?? {});
        const cleared = wrong.reduce((bits, [id]) => bits & ~(masks.get("wrong:" + id) ?? 0n), grants);
        enter(beat.next, cleared, key);
        const choices = content?.beats[id].choices;
        if (!detours.has(id)) detours.set(id, new Set());
        const targets = detours.get(id);
        if (!choices || choices.some(choice => !choice.correct && !choice.misconception)) targets.add(enter(beat.onWrong, earned, key));
        for (const [misconception, target] of wrong) targets.add(enter(target, earned | (masks.get("wrong:" + misconception) ?? 0n), key));
        break;
      }
      case "branch":
        enter(earned & masks.get(beat.skill ? "skill:" + beat.skill : "wrong:" + beat.misconception) ? beat.ifMet : beat.ifMissing, earned, key);
        break;
      default:
        enter(beat.next, earned, key);
    }
  }
  for (const [checkpoint, targets] of detours) {
    const remaining = new Map(queue.map(state => [state.key, state.outgoing.length]));
    const proven = new Set(queue.filter(state => state.id === checkpoint).map(state => state.key));
    const pending = [...proven];
    while (pending.length) {
      for (const previous of states.get(pending.pop()).incoming) {
        if (proven.has(previous)) continue;
        const exits = remaining.get(previous) - 1;
        remaining.set(previous, exits);
        if (exits === 0) {
          proven.add(previous);
          pending.push(previous);
        }
      }
    }
    requireValue([...targets].every(key => states.get(key).id !== checkpoint && proven.has(key)), `beat ${checkpoint}`,
      "the incorrect-answer detour must lead back to this question in every reachable learner state");
  }
  const reached = new Set(queue.map(state => state.id));
  for (const id of beats.keys()) requireValue(reached.has(id), `beat ${id}`, "unreachable with the available skill grants");
  const canFinish = new Set();
  while (endings.length) {
    const key = endings.pop();
    if (canFinish.has(key)) continue;
    canFinish.add(key);
    endings.push(...states.get(key).incoming);
  }
  for (const state of queue) requireValue(canFinish.has(state.key), `beat ${state.id}`, "a reachable mastery state has no path to an ending");
}

export function validatePlan(plan) {
  object(plan, "plan", ["version", "id", "title", "language", "start", "summary", "objectives", "sourceUnitIds", "acts"]);
  requireValue(plan.version === 1 && validId(plan.id), "plan", "expected version 1 and a lowercase id");
  for (const key of ["title", "summary"]) requireValue(nonempty(plan[key]), "plan", `${key} is required`);
  requireValue(typeof plan.language === "string" && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(plan.language), "plan", "language must be a language tag");
  array(plan.objectives, "plan.objectives", value => value && validId(value.id) && nonempty(value.text), "provide learning objectives with id and text", 1);
  plan.objectives.forEach(item => object(item, `objective ${item.id}`, ["id", "text"]));
  const objectives = plan.objectives.map(item => item.id);
  unique(objectives, "plan.objectives");
  array(plan.acts, "plan.acts", act => act && validId(act.id), "provide at least one act with a lowercase id", 1);
  unique(plan.acts.map(act => act.id), "plan.acts");
  const sourceUnits = plan.sourceUnitIds ?? [];
  array(sourceUnits, "plan.sourceUnitIds", validId, "source units need lowercase ids");
  unique(sourceUnits, "plan.sourceUnitIds");
  const covered = [];
  const usedUnits = [];
  const beats = new Map();
  for (const act of plan.acts) {
    object(act, `act ${act.id}`, ["id", "objectiveIds", "sourceUnitIds", "beats"]);
    array(act.objectiveIds, `act ${act.id}`, id => objectives.includes(id), "objectiveIds must reference known objectives");
    covered.push(...act.objectiveIds);
    const assigned = act.sourceUnitIds ?? [];
    array(assigned, `act ${act.id}`, id => sourceUnits.includes(id), "sourceUnitIds must reference source units");
    usedUnits.push(...assigned);
    array(act.beats, `act ${act.id}`, beat => beat && validId(beat.id), "provide at least one beat with a lowercase id", 1);
    for (const beat of act.beats) {
      const at = `beat ${beat.id}`;
      requireValue(has(BEATS, beat.type), at, "unknown beat type");
      object(beat, at, ["id", "type", "intent", ...BEATS[beat.type]]);
      requireValue(!beats.has(beat.id) && nonempty(beat.intent), at, "duplicate id or missing intent");
      if (beat.type === "explore" && beat.goal !== undefined) {
        validateGoal(beat.goal, at + ".goal");
      }
      if (beat.type === "explain" && beat.autoAdvance !== undefined) requireValue(beat.autoAdvance === "audio", at, "autoAdvance must be audio");
      if (beat.type === "mcq") {
        if (beat.grants !== undefined) {
          array(beat.grants, at, validId, "grants must be skill ids");
          unique(beat.grants, at);
        }
        if (beat.misconceptions !== undefined) {
          object(beat.misconceptions, at + ".misconceptions");
          requireValue(Object.keys(beat.misconceptions).every(validId), at, "misconceptions need lowercase ids");
        }
      }
      requireValue(nextTargets(beat).every(validId), at, "provide every transition target");
      if (beat.type === "branch") {
        requireValue((validId(beat.skill) && beat.misconception === undefined) ||
          (validId(beat.misconception) && beat.skill === undefined), at, "branch must name one skill or misconception");
        requireValue(beat.ifMet !== beat.ifMissing, at, "branch arms must differ");
      }
      beats.set(beat.id, beat);
    }
  }
  unique(covered, "plan objective coverage");
  unique(usedUnits, "plan source coverage");
  requireValue(usedUnits.length === sourceUnits.length, "plan source coverage", "assign every source unit to exactly one act");
  requireValue(covered.length === objectives.length, "plan objective coverage", "assign every objective to exactly one act");
  requireValue(beats.has(plan.start) && beats.get(plan.start).type !== "branch", "plan.start", "start must be a visible beat");
  const all = [...beats.values()];
  requireValue(all.some(beat => beat.type === "explore" && beat.goal), "plan", "at least one learner action must gate advancement");
  const misconceptions = new Set(all.flatMap(beat => Object.keys(beat.misconceptions ?? {})));
  const granted = new Set(all.flatMap(beat => beat.grants ?? []));
  for (const beat of all) {
    const at = `beat ${beat.id}`;
    for (const target of nextTargets(beat)) requireValue(beats.has(target), at, `unknown transition target "${target}"`);
    if (beat.type === "branch") requireValue(beat.skill ? granted.has(beat.skill) : misconceptions.has(beat.misconception), at, "branch references a skill or misconception no checkpoint sets");
  }
  const reachable = visit(plan.start, id => nextTargets(beats.get(id)));
  for (const beat of all) {
    const at = `beat ${beat.id}`;
    requireValue(reachable.has(beat.id), at, "beat is unreachable from start");
    if (beat.type === "mcq") {
      const detours = [beat.onWrong, ...Object.values(beat.misconceptions ?? {})];
      requireValue(beat.next !== beat.id && !detours.includes(beat.next), at, "the correct answer needs an onward path distinct from remediation");
    }
    if (beat.type === "branch") {
      requireValue(nextTargets(beat).every(id => beats.get(id).type !== "branch"), at, "each branch target must be a visible beat");
    }
  }
  for (const type of ["explain", "explore", "mcq"]) {
    requireValue(all.some(beat => beat.type === type), "plan", `an interactive lesson needs a ${type} beat`);
  }
  validateMasteryRoutes(plan.start, beats);
  return beats;
}

function validateControls(list, goal, at) {
  array(list, at, item => item && validId(item.id) && nonempty(item.label), "provide labelled controls with ids", 1);
  unique(list.map(control => control.id), at);
  for (const control of list) {
    const where = at + "." + control.id;
    const base = ["id", "label", "type", "initial"];
    if (control.type === "range") {
      object(control, where, [...base, "min", "max", "step", "unit"]);
      requireValue([control.min, control.max, control.step].every(Number.isFinite) &&
        control.min < control.max && control.step > 0 && control.min + control.step > control.min &&
        Number.isSafeInteger(Math.round((control.max - control.min) / control.step)) && controlAccepts(control, control.max),
      where, "range cannot reach its maximum with the given step");
      if (control.unit !== undefined) requireValue(typeof control.unit === "string", where, "unit must be text");
    } else if (control.type === "text") {
      object(control, where, [...base, "maxLength", "samples"]);
      if (control.maxLength !== undefined) requireValue(Number.isInteger(control.maxLength) && control.maxLength > 0 && control.maxLength <= 1000, where, "maxLength must be between 1 and 1000");
      if (control.samples !== undefined) {
        array(control.samples, where, value => controlAccepts(control, value) && value !== control.initial,
          "sample values must be playable and differ from the initial value", 1);
        unique(control.samples, where);
      }
    } else if (control.type === "select") {
      object(control, where, [...base, "options"]);
      array(control.options, where, option => option && nonempty(option.value) && nonempty(option.label), "select needs at least two labeled options", 2);
      control.options.forEach(option => object(option, where, ["value", "label"]));
      unique(control.options.map(option => option.value), where);
    } else {
      object(control, where, base);
      requireValue(control.type === "toggle", where, "unknown control type");
    }
    requireValue(controlAccepts(control, control.initial), where, "initial value is unavailable");
  }
  if (!goal) return;
  if (goal.expression !== undefined) {
    for (const [id, value] of Object.entries(goal.sample)) {
      const control = list.find(item => item.id === id);
      requireValue(control?.type === "range" && controlAccepts(control, value), at,
        `calculated goal sample needs a playable value for the range control "${id}"`);
    }
    requireValue(atGoal({ goal, controls: list }, { values: goal.sample }), at,
      "the sample must produce a finite result within the calculated goal range");
  }
  for (const condition of goalConditions(goal)) {
    const control = list.find(item => item.id === condition.control);
    requireValue(targetValue(condition, control) !== undefined, at, "the goal is unreachable with these controls");
  }
  const values = Object.fromEntries(list.map(item => [item.id, item.initial]));
  requireValue(!atGoal({ goal, controls: list }, { values }), at, "the learner must change a control to reach the target");
}

function figureValue(value, figure, at) {
  if (Number.isFinite(value)) return;
  object(value, at, ["control", "scale", "offset"]);
  requireValue(figure.controls.includes(value.control) && Number.isFinite(value.scale ?? 1) && Number.isFinite(value.offset ?? 0), at, "invalid numeric binding");
}

export function validateFigure(id, figure) {
  const at = `figure ${id}`;
  object(figure, at);
  requireValue(validId(id) && nonempty(figure.title), at, "figure needs a lowercase id and accessible title");
  if (figure.kind === "image") {
    object(figure, at, ["kind", "title", "file"]);
    requireValue(nonempty(figure.file), at, "image file is required");
    return;
  }
  const common = ["kind", "title", "controls", "scenes", "layers"];
  array(figure.controls, at, validId, "declare the control ids");
  unique(figure.controls, at);
  object(figure.scenes, at + ".scenes");
  requireValue(Object.keys(figure.scenes).length > 0, at, "declare at least one scene");
  for (const [scene, parts] of Object.entries(figure.scenes)) {
    requireValue(validId(scene), at, "scene names must be lowercase ids");
    array(parts, at + "." + scene, validId, "declare visible part ids", 1);
    unique(parts, at + "." + scene);
  }
  if (figure.layers !== undefined) {
    object(figure.layers, at + ".layers");
    const known = new Set(Object.values(figure.scenes).flat());
    for (const [layer, parts] of Object.entries(figure.layers)) {
      requireValue(validId(layer), at, "layer names must be lowercase ids");
      array(parts, at + "." + layer, id => known.has(id), "layers must use declared parts", 1);
      unique(parts, at + "." + layer);
    }
  }
  if (figure.kind === "html") {
    object(figure, at, [...common, "file"]);
    requireValue(nonempty(figure.file), at, "HTML figure file is required");
    return;
  }
  requireValue(figure.kind === "svg", at, "figure kind must be svg, html, or image");
  object(figure, at, [...common, "viewBox", "parts"]);
  array(figure.viewBox, at, Number.isFinite, "viewBox must have four finite coordinates", 4);
  requireValue(figure.viewBox.length === 4 && figure.viewBox[2] > 0 && figure.viewBox[3] > 0, at, "viewBox must have a positive width and height");
  array(figure.parts, at, part => part && validId(part.id) && has(SHAPES, part.type), "provide typed parts with ids", 1);
  const ids = figure.parts.map(part => part.id);
  unique(ids, at);
  const used = new Set(Object.values(figure.scenes).flat());
  requireValue([...used].every(id => ids.includes(id)) && ids.every(id => used.has(id)), at, "scenes and figure parts must reference each other");
  for (const part of figure.parts) {
    const where = at + "." + part.id;
    const fields = SHAPES[part.type];
    object(part, where, ["id", "type", "tone", ...fields]);
    requireValue(["ink", "accent", "muted"].includes(part.tone), where, "tone must be ink, accent, or muted");
    for (const key of fields) {
      if (key === "label") requireValue(nonempty(part.label), where, "text label is required");
      else if (key === "points") {
        array(part.points, where, point => Array.isArray(point) && point.length === 2, "polygon needs at least three points", 3);
        part.points.flat().forEach(value => figureValue(value, figure, where));
      } else figureValue(part[key], figure, where);
    }
  }
}

function checkSvgBounds(figure, pose, values, controls, at) {
  const ranges = new Map(controls.map(control => [
    control.id,
    control.type === "toggle" ? [0, 1] : [control.min, control.max],
  ]));
  function interval(...terms) {
    let constant = 0;
    const slopes = new Map();
    for (const [value, multiplier] of terms) {
      if (multiplier === 0) continue;
      if (typeof value === "number") {
        constant += value * multiplier;
      } else {
        constant += (value.offset ?? 0) * multiplier;
        const slope = (slopes.get(value.control) ?? 0) + (value.scale ?? 1) * multiplier;
        slopes.set(value.control, slope);
      }
    }
    let min = constant;
    let max = constant;
    for (const [key, slope] of slopes) {
      const samples = ranges.get(key) ?? [Number(values[key])];
      const endpoints = samples.map(value => value * slope);
      min += Math.min(...endpoints);
      max += Math.max(...endpoints);
    }
    return [min, max];
  }

  const [left, top, width, height] = figure.viewBox;
  for (const part of figure.parts.filter(part => figure.scenes[pose.scene].includes(part.id))) {
    const where = at + " figure part " + part.id;
    function bounds(x, y, marginX = 0, marginY = 0, symmetric = false) {
      const [minWidth] = interval([marginX, 1]);
      const [minHeight] = interval([marginY, 1]);
      const [minX] = interval([x, 1], [marginX, symmetric ? -1 : 0]);
      const [minY] = interval([y, 1], [marginY, symmetric ? -1 : 0]);
      const [, maxX] = interval([x, 1], [marginX, 1]);
      const [, maxY] = interval([y, 1], [marginY, 1]);
      requireValue(minWidth >= 0 && minHeight >= 0 && minX >= left && minY >= top &&
        maxX <= left + width && maxY <= top + height, where, "coordinates can leave the viewBox at a control extreme");
    }

    switch (part.type) {
      case "line":
        bounds(part.x1, part.y1);
        bounds(part.x2, part.y2);
        break;
      case "polygon":
        part.points.forEach(([x, y]) => bounds(x, y));
        break;
      case "rect":
        bounds(part.x, part.y, part.width, part.height);
        break;
      case "circle":
        bounds(part.cx, part.cy, part.r, part.r, true);
        break;
      case "text":
        bounds(part.x, part.y);
        break;
    }
  }
}

function validatePose(detail, figures, at, interactive, narrationDraft) {
  const pose = detail.figure;
  if (pose === undefined) {
    requireValue(!interactive && detail.cues === undefined, at, "interactive beats and narration cues require a figure");
    return;
  }
  object(pose, at + ".figure", ["id", "scene", "values", "highlight", "layers"]);
  requireValue(has(figures, pose.id), at, "unknown figure");
  const figure = figures[pose.id];
  if (figure.kind === "image") {
    requireValue(!interactive && pose.scene === undefined && pose.values === undefined && pose.highlight === undefined && pose.layers === undefined && detail.cues === undefined, at, "images have no interactive state or cues");
    return;
  }
  requireValue(has(figure.scenes, pose.scene), at, "unknown figure scene");
  const values = pose.values ?? {};
  object(values, at + ".figure.values", figure.controls);
  for (const [key, value] of Object.entries(values)) {
    requireValue(Number.isFinite(value) || typeof value === "boolean" || typeof value === "string", at, `invalid figure value for "${key}"`);
  }
  const learnerControls = new Set((detail.controls ?? []).map(control => control.id));
  requireValue([...learnerControls].every(key => figure.controls.includes(key)), at, "a learner control has no figure binding");
  requireValue(figure.controls.every(key => learnerControls.has(key) || has(values, key)), at, "provide an initial value for each figure control");
  requireValue([...learnerControls].every(key => !has(values, key)), at, "learner control defaults belong in controls, not figure.values");
  if (figure.kind === "svg") {
    requireValue((detail.controls ?? []).every(control => ["range", "toggle"].includes(control.type)) &&
      Object.values(values).every(value => typeof value !== "string"), at, "text and select controls require an HTML figure");
    checkSvgBounds(figure, pose, values, detail.controls ?? [], at);
  }
  const checkLayers = layers => {
    if (layers === undefined) return;
    object(layers, at + ".layers", Object.keys(figure.layers ?? {}));
    requireValue(Object.values(layers).every(value => typeof value === "boolean"), at, "layer visibility must be boolean");
  };
  function checkPose(cue) {
    checkLayers(cue?.layers);
    const state = figurePose(figure, pose, {}, cue);
    requireValue(has(figure.scenes, state.scene), at, "unknown figure scene");
    array(state.highlight, at, id => state.parts.includes(id), "highlighted parts must be visible in this scene");
    if (figure.kind === "svg" && cue?.scene) checkSvgBounds(figure, { ...pose, scene: state.scene }, values, detail.controls ?? [], at);
  }
  checkLayers(pose.layers);
  checkPose();
  if (detail.cues !== undefined) {
    array(detail.cues, at, item => item && Number.isFinite(item.at) && item.at >= 0, "cues need times in seconds", 1);
    requireValue(nonempty(detail.audio) || (narrationDraft && nonempty(detail.narration)), at, "narration cues need a local audio file or a narration draft");
    let previous = -1;
    let cueState = {};
    for (const cue of detail.cues) {
      object(cue, at + ".cues", ["at", "highlight", "anchor", "scene", "layers"]);
      requireValue(cue.at > previous, at, "cue times must increase");
      if (cue.anchor !== undefined) {
        requireValue(nonempty(cue.anchor) && detail.narration?.includes(cue.anchor), at, "cue anchor is absent from the narration");
      }
      cueState = { ...cueState, ...cue, layers: { ...cueState.layers, ...cue.layers } };
      checkPose(cueState);
      previous = cue.at;
    }
  }
}

export function validateContent(beats, content, plan, { narrationDraft = false } = {}) {
  object(content, "content", ["beats", "figures", "tutor", "labels"]);
  if (content.labels !== undefined || (plan && !builtInLocale(plan.language))) {
    const labels = Object.keys(UI_TEXT.en);
    object(content.labels, "content.labels", labels);
    requireValue(REQUIRED_LABELS.every(key => nonempty(content.labels[key])) && Object.values(content.labels).every(nonempty),
      "content.labels", "provide every required localized player label and nonempty optional labels");
  }
  object(content.beats, "content.beats");
  object(content.figures, "content.figures");
  object(content.tutor, "content.tutor", ["brief", "fallback"]);
  requireValue(nonempty(content.tutor.brief) && nonempty(content.tutor.fallback), "content.tutor", "provide the tutor brief and standalone fallback");
  const expected = [...beats.values()].filter(beat => beat.type !== "branch");
  for (const id of Object.keys(content.beats)) {
    requireValue(beats.has(id) && beats.get(id).type !== "branch", `content beat ${id}`, "content must match a visible beat in the plan");
  }
  for (const [id, figure] of Object.entries(content.figures)) validateFigure(id, figure);
  const used = new Set();
  for (const beat of expected) {
    const at = `content beat ${beat.id}`;
    const detail = content.beats[beat.id];
    const extra = beat.type === "explore" ? ["controls"] : beat.type === "mcq" ? ["choices"] : [];
    object(detail, at, [...TEXT_FIELDS, ...extra]);
    requireValue(nonempty(detail.title) && nonempty(detail.text), at, "title and text are required");
    for (const key of ["audio", "hint", "narration"]) {
      if (detail[key] !== undefined) requireValue(nonempty(detail[key]), at, `${key} must be non-empty text`);
    }
    if (beat.autoAdvance) requireValue(nonempty(detail.audio) || (narrationDraft && nonempty(detail.narration)), at, "automatic advance needs local narration audio");
    if (beat.type === "explore") validateControls(detail.controls, beat.goal, at);
    if (beat.type === "mcq") {
      array(detail.choices, at, choice => choice && nonempty(choice.label) && typeof choice.correct === "boolean" && nonempty(choice.feedback), "provide two or more choices with labels, correctness, and feedback", 2);
      for (const choice of detail.choices) {
        object(choice, at + ".choices", ["label", "correct", "feedback", "misconception"]);
        if (choice.misconception !== undefined) requireValue(!choice.correct && Object.hasOwn(beat.misconceptions ?? {}, choice.misconception), at, "wrong choice references an undeclared misconception");
      }
      for (const misconception of Object.keys(beat.misconceptions ?? {})) {
        requireValue(detail.choices.some(choice => choice.misconception === misconception), at, `no wrong choice records "${misconception}"`);
      }
      unique(detail.choices.map(choice => choice.label.trim()), at + ".choices");
      requireValue(detail.choices.filter(choice => choice.correct).length === 1, at, "mark exactly one correct answer");
    }
    validatePose(detail, content.figures, at, beat.type === "explore", narrationDraft);
    if (detail.figure) used.add(detail.figure.id);
  }
  for (const id of Object.keys(content.figures)) requireValue(used.has(id), `figure ${id}`, "figure is never shown");
  if (plan) validateMasteryRoutes(plan.start, beats, content);
}
