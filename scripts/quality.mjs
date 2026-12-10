import { atGoal, figurePose, goalConditions, replayLesson, startSession, targetValue, transition } from "./runtime.mjs";

export function finding(category, code, severity, message, target = {}) {
  return { category, code, severity, message, ...target };
}

export function exerciseRoutes(course, entryPaths) {
  const start = startSession(course);
  const queue = [{ session: start, events: [] }];
  const visited = new Set();
  let finished;
  const enough = entry => {
    const state = entry.session.current;
    return JSON.stringify([state.id, [...state.skills].sort(), [...state.misconceptions].sort()]);
  };
  for (let index = 0; index < queue.length && index < 20000; index++) {
    const { session, events } = queue[index];
    const state = session.current;
    const beat = course.beats[state.id];
    if (beat.oneScreen && entryPaths && !entryPaths.has(beat.id)) entryPaths.set(beat.id, events);
    if (beat.type === "end") {
      finished ??= events;
      continue;
    }
    const routes = beat.type === "mcq" ? beat.choices.map((_, index) => [{ type: "answer", index }]) :
      beat.type === "free-response" ? beat.response.samples.map(value => [{ type: "answer", value }]) :
      beat.type === "reflect" ? [[{ type: "answer", value: beat.reflection.sample }]] :
      beat.type === "explore" && !atGoal(beat, state) ? [goalEventsFor(beat)] : [[]];
    for (const route of routes) {
      const steps = [...route, { type: "advance" }];
      const next = steps.reduce((current, event) => current && transition(course, current, event), session);
      if (!next) throw new Error(`Cannot exercise beat ${beat.id}`);
      const nextEvents = [...events, ...steps];
      const echoed = replayLesson(course, nextEvents);
      if (JSON.stringify(echoed) !== JSON.stringify(next)) throw new Error(`Replay differs after beat ${beat.id}`);
      const entry = { session: next, events: nextEvents };
      const key = enough(entry);
      if (!visited.has(key)) {
        if (visited.size >= 20000) throw new Error("Too many distinct states to verify lesson replay");
        visited.add(key);
        queue.push(entry);
      }
    }
  }
  if (!finished) throw new Error("No replayable path reaches the ending");
  return finished;
}

const normalized = text => text.normalize("NFC").replace(/\s+/gu, " ").trim();
const sharing = (seen, id, entries) => {
  const previous = seen.get(id);
  if (previous) previous.push(...entries);
  else seen.set(id, [...entries]);
};

export function inspectLesson(course, plan, entryPaths) {
  const issues = [];
  let replay;
  try {
    replay = exerciseRoutes(course, entryPaths);
  } catch (error) {
    issues.push(finding("mechanics", "REPLAY", "error", error.message));
  }

  const prose = new Map();
  const shown = new Map();
  const pointed = new Set();
  const beats = Object.values(course.beats);
  const scopes = new Map(plan.acts.flatMap(act => act.beats.map(beat => [beat.id, act.id])));
  for (const beat of beats) {
    if (beat.type === "branch") continue;
    for (const line of beat.text.split(/\n+/)) {
      const key = normalized(line);
      if (key.length < 16) continue;
      const earlier = prose.get(key);
      if (earlier && earlier !== beat.id) {
        issues.push(finding("cohesion", "REPEATED_LINE", "warning", `Repeated lesson text from beat ${earlier}`, { beat: beat.id, act: scopes.get(beat.id) }));
      } else prose.set(key, beat.id);
    }
    if (beat.narration && normalized(beat.narration) === normalized(beat.text)) {
      issues.push(finding("cohesion", "NARRATION_ECHOES_TEXT", "warning", "Narration repeats the on-screen text", { beat: beat.id, act: scopes.get(beat.id) }));
    }

    const pose = beat.figure;
    if (!pose || course.figures[pose.id].kind === "image") continue;
    const figure = course.figures[pose.id];
    const cueStates = (beat.cues ?? []).reduce((states, cue) => {
      const prior = states.at(-1);
      states.push({ ...prior, ...cue, layers: { ...prior?.layers, ...cue.layers } });
      return states;
    }, []);
    for (const cue of [undefined, ...cueStates]) {
      const state = figurePose(figure, pose, {}, cue);
      sharing(shown, pose.id, [state.parts]);
      if (state.highlight.length) pointed.add(pose.id);
    }
  }

  for (const [figureId, figure] of Object.entries(course.figures)) {
    if (figure.kind === "image") continue;
    const poses = shown.get(figureId) ?? [];
    const declaredParts = new Set(Object.values(figure.scenes).flat());
    const usedParts = new Set(poses.flat());
    const omitted = [...declaredParts].filter(part => !usedParts.has(part));
    if (omitted.length) issues.push(finding("visual", "PART_UNUSED", "warning", `Parts never shown: ${omitted.join(", ")}`, { figure: figureId }));
    const layered = Object.keys(figure.layers ?? {}).length > 0;
    if (layered && !poses.some(parts => parts.length === declaredParts.size)) {
      issues.push(finding("visual", "NEVER_COMPLETE", "warning", "No pose shows the complete figure", { figure: figureId }));
    }
    if (layered && poses.length > 1 && poses.every(parts => parts.length === declaredParts.size)) {
      issues.push(finding("visual", "ALL_AT_ONCE", "warning", "All figure layers appear at once throughout", { figure: figureId }));
    }
    if (!pointed.has(figureId)) issues.push(finding("visual", "NEVER_POINTS", "warning", "No beat highlights a figure part", { figure: figureId }));
  }
  return { issues, replay };
}

export function goalEventsFor(beat) {
  const targets = beat.goal?.sample ?? Object.fromEntries(goalConditions(beat.goal).map(condition => [
    condition.control, targetValue(condition, beat.controls.find(item => item.id === condition.control)),
  ]));
  return Object.entries(targets).map(([control, value]) => ({ type: "control", control, value }));
}

export function samplesFor(beat) {
  const samples = [];
  const targets = new Map(goalEventsFor(beat).map(event => [event.control, event.value]));
  for (const control of beat.controls ?? []) {
    const goal = targets.get(control.id);
    const values = control.type === "range" ? [control.min, control.max] :
      control.type === "toggle" ? [!control.initial] :
        control.type === "select" ? control.options.map(option => option.value) :
          [...(control.samples ?? [])];
    if (goal !== undefined) values.push(goal);
    for (const value of new Set(values)) {
      if (value !== control.initial) samples.push({ type: "control", control: control.id, value });
    }
  }
  return samples;
}
