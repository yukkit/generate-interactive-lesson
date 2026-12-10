import { evaluateExpression } from "./expression.mjs";
import { checkMasteryRoutes } from "./paths.mjs";
import { TUTOR_COMMANDS } from "./tutor-protocol.mjs";

export const UI_TEXT = {
  en: { next: "Continue", retry: "Review the hint", restart: "Start over", back: "Previous step", help: "Study help", right: "Correct", wrong: "Try again", ready: "Goal reached", waiting: "Meet the goal to continue", ask: "Ask the tutor", send: "Ask", busy: "Waiting for the tutor…", unavailable: "The tutor is unavailable. You can still use the study help.", close: "Close", observe: "Observe", explore: "Try it", checkpoint: "Check your thinking", remediate: "Try another way", recap: "Recap", objectives: "Learning goal", returnToQuestion: "Try the question again", submitAnswer: "Submit answer", captions: "Captions", speed: "Playback speed", actionRefused: "The tutor’s actions could not be applied. Ask again to continue." },
  "zh-Hans": { next: "继续", retry: "查看提示", restart: "重新开始", back: "上一步", help: "学习提示", right: "答对了", wrong: "再想一想", ready: "已达成目标", waiting: "完成操作目标后继续", ask: "问导师", send: "提问", busy: "正在等待导师回复…", unavailable: "导师暂时不可用，你仍可以查看学习提示。", close: "关闭", observe: "先观察", explore: "动手试一试", checkpoint: "想一想", remediate: "换个方法", recap: "回顾", objectives: "学习目标", returnToQuestion: "回到原题再试", submitAnswer: "提交答案", captions: "字幕", speed: "播放速度", actionRefused: "导师的操作未能应用。你可以重新提问。" },
  "zh-Hant": { next: "繼續", retry: "查看提示", restart: "重新開始", back: "上一步", help: "學習提示", right: "答對了", wrong: "再想一想", ready: "已達成目標", waiting: "完成操作目標後繼續", ask: "問導師", send: "提問", busy: "正在等待導師回覆…", unavailable: "導師暫時無法回覆，你仍可以查看學習提示。", close: "關閉", observe: "先觀察", explore: "動手試一試", checkpoint: "想一想", remediate: "換個方法", recap: "回顧", objectives: "學習目標", returnToQuestion: "回到原題再試", submitAnswer: "送出答案", captions: "字幕", speed: "播放速度", actionRefused: "導師的操作未能套用。你可以重新提問。" },
};
export function builtInLocale(language) {
  const locale = new Intl.Locale(language);
  if (locale.language === "en") return "en";
  if (locale.language !== "zh") return null;
  return locale.script === "Hant" || (!locale.script && ["TW", "HK", "MO"].includes(locale.region)) ? "zh-Hant" : "zh-Hans";
}
export const REQUIRED_LABELS = ["next", "retry", "restart", "back", "help", "right", "wrong", "ready", "waiting", "ask", "send", "busy", "unavailable", "close"];

export function labelsFor(language, labels) {
  return { ...UI_TEXT[builtInLocale(language)], ...labels };
}
export function controlAccepts(control, value) {
  if (!control) return false;
  if (control.type === "toggle") return typeof value === "boolean";
  if (control.type === "text") return typeof value === "string" && value.length <= (control.maxLength ?? 200);
  if (control.type === "select") return control.options.some(option => option.value === value);
  if (!Number.isFinite(value) || value < control.min || value > control.max) return false;
  const position = (value - control.min) / control.step;
  return Math.abs(position - Math.round(position)) < 1e-8;
}
export function goalConditions(goal) {
  return goal && goal.expression === undefined ? goal.all ?? [goal] : [];
}
function controlPosition(control, value) {
  return Math.round((value - control.min) / control.step);
}
function rangeValue(control, position) {
  return Math.min(control.max, control.min + position * control.step);
}
function rangePositions(control, [lower, upper]) {
  return [
    Math.max(0, Math.ceil((lower - control.min) / control.step - 1e-8)),
    Math.min(controlPosition(control, control.max), Math.floor((upper - control.min) / control.step + 1e-8)),
  ];
}
function satisfies(condition, control, value) {
  if (condition.between) {
    const [first, last] = rangePositions(control, condition.between);
    const position = controlPosition(control, value);
    return position >= first && position <= last;
  }
  if (control.type === "text") return value.trim() === condition.equals.trim();
  if (control.type !== "range") return value === condition.equals;
  return controlPosition(control, value) === controlPosition(control, condition.equals);
}
export function atGoal(beat, state) {
  const { goal } = beat;
  if (goal?.expression !== undefined) {
    const variables = Object.fromEntries(Object.entries(goal.variables).map(([name, id]) => {
      const control = beat.controls.find(item => item.id === id);
      return [name, rangeValue(control, controlPosition(control, state.values[id]))];
    }));
    try {
      const result = evaluateExpression(goal.expression, variables);
      const [lower, upper] = goal.between;
      const roundoff = bound => 4 * Number.EPSILON * Math.max(Math.abs(bound), Math.abs(result));
      return lower - result <= roundoff(lower) && result - upper <= roundoff(upper);
    } catch {
      return false;
    }
  }
  return goalConditions(goal).every(condition => {
    const control = beat.controls.find(item => item.id === condition.control);
    return satisfies(condition, control, state.values[condition.control]);
  });
}
export function targetValue(condition, control) {
  if (!control) return undefined;
  if (!condition.between) return controlAccepts(control, condition.equals) ? condition.equals : undefined;
  if (control.type !== "range") return undefined;
  const [first, last] = rangePositions(control, condition.between);
  if (first > last) return undefined;
  return rangeValue(control, first);
}
export function enterBeat(course, id, skills = [], misconceptions = []) {
  let beat = course.beats[id];
  if (beat.type === "branch") {
    const matched = beat.skill ? skills.includes(beat.skill) : misconceptions.includes(beat.misconception);
    beat = course.beats[matched ? beat.ifMet : beat.ifMissing];
  }
  return {
    id: beat.id,
    skills,
    misconceptions,
    values: Object.fromEntries((beat.controls ?? []).map(control => [control.id, control.initial])),
    answer: null,
  };
}
export function startSession(course) {
  return { current: enterBeat(course, course.start), history: [] };
}
export function isQuestion(beat) {
  return beat.type === "mcq" || beat.type === "free-response";
}
export const RESPONSE_LIMIT = 300;
export const REFLECTION_LIMIT = 2000;
export function responseAccepts(value, limit = RESPONSE_LIMIT) {
  return typeof value === "string" && value.length <= limit && Boolean(value.trim());
}
export function answerOutcome(beat, answer) {
  if (beat.type === "mcq") return beat.choices[answer];
  const { response } = beat;
  const clean = text => text.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
  const input = clean(answer);
  let correct;
  if (response.between) {
    const number = input.replace(",", ".");
    const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/u.test(number) ? Number(number) : NaN;
    correct = Number.isFinite(numeric) && numeric >= response.between[0] && numeric <= response.between[1];
  } else {
    correct = response.values.some(value => clean(value) === input);
  }
  return { correct, feedback: correct ? response.correctFeedback : response.wrongFeedback };
}
export function activeCourse(course, session) {
  return session.beatOverrides ? { ...course, beats: { ...course.beats, ...session.beatOverrides } } : course;
}
export function transition(base, session, event) {
  if (event.type === "tutor") return applyTutorTurn(base, session, event).session;
  const course = activeCourse(base, session);
  const state = session.current;
  const beat = course.beats[state.id];
  switch (event.type) {
    case "restart": return startSession(base);
    case "back": {
      const previous = session.history.at(-1);
      return previous ? { ...session, focus: undefined, current: previous, history: session.history.slice(0, -1) } : null;
    }
    case "revisit": {
      const index = session.history.findLastIndex(item => item.id === event.beat);
      return index < 0 ? null : { ...session, focus: undefined, current: session.history[index], history: session.history.slice(0, index) };
    }
    case "control": {
      const control = beat.controls?.find(item => item.id === event.control);
      return controlAccepts(control, event.value) ?
        { ...session, current: { ...state, values: { ...state.values, [control.id]: event.value } } } : null;
    }
    case "answer": {
      if (state.answer !== null) return null;
      if (beat.type === "mcq" && Number.isInteger(event.index) && beat.choices[event.index]) {
        return { ...session, current: { ...state, answer: event.index } };
      }
      if ((beat.type === "free-response" || beat.type === "reflect") &&
          responseAccepts(event.value, beat.type === "reflect" ? REFLECTION_LIMIT : RESPONSE_LIMIT)) {
        return { ...session, current: { ...state, answer: event.value.trim() } };
      }
      return null;
    }
    case "advance": {
      if (beat.type === "end" || (beat.type === "explore" && !atGoal(beat, state)) ||
          ((isQuestion(beat) || beat.type === "reflect") && state.answer === null)) return null;
      let target = beat.next;
      let { skills, misconceptions } = state;
      if (isQuestion(beat)) {
        const choice = answerOutcome(beat, state.answer);
        if (choice.correct) {
          skills = [...new Set([...skills, ...(beat.grants ?? [])])];
          misconceptions = misconceptions.filter(id => !Object.hasOwn(beat.misconceptions ?? {}, id));
        } else {
          target = beat.misconceptions?.[choice.misconception] ?? beat.onWrong;
          if (choice.misconception) misconceptions = [...new Set([...misconceptions, choice.misconception])];
        }
      }
      return { ...session, focus: undefined, current: enterBeat(course, target, skills, misconceptions), history: [...session.history, state] };
    }
    default: return null;
  }
}
export function cueAt(beat, time) {
  return (beat.cues ?? []).filter(item => item.at <= time).reduce((result, item) => ({
    ...result, ...item, layers: { ...result.layers, ...item.layers },
  }), {});
}
export function applyTutorTurn(base, initial, { commands, at = 0 }) {
  const fail = (index, type, reason) => ({ session: null, refusal: { index, type, reason } });
  if (!Array.isArray(commands) || commands.length > 8 || !Number.isFinite(at) || at < 0) {
    return fail(-1, "turn", "invalid-batch");
  }
  const string = (value, limit) => typeof value === "string" && value.length <= limit && value.trim().length > 0;
  let session = initial;
  let edited = false;
  let navigated = false;
  let topology = false;
  const messages = [];
  const writeBeats = edits => { session = { ...session, beatOverrides: { ...session.beatOverrides, ...edits } }; };
  for (const [index, command] of commands.entries()) {
    const course = activeCourse(base, session);
    const state = session.current;
    const beat = course.beats[state.id];
    const type = string(command?.type, 40) ? command.type : "unknown";
    const target = id => typeof id === "string" && Object.hasOwn(course.beats, id) ? course.beats[id] : undefined;
    const reject = reason => fail(index, type, reason);
    if (!Object.hasOwn(TUTOR_COMMANDS, type)) return reject("unsupported-command");
    if (Object.keys(command).some(key => key !== "type" && !TUTOR_COMMANDS[type].includes(key))) return reject("unexpected-command-field");
    switch (type) {
      case "noop": break;
      case "speak":
      case "explain":
        if (!string(command.text, 4000) || (type === "explain" && !string(command.title, 200))) return reject("invalid-explanation");
        messages.push({ text: command.text, title: type === "explain" ? command.title : undefined });
        break;
      case "focus":
      case "annotate": {
        const figure = course.figures[beat.figure?.id];
        const visible = figure ? figurePose(figure, beat.figure, state.values, cueAt(beat, navigated ? 0 : at)).parts : [];
        if (!Array.isArray(command.parts) || !command.parts.every(id => visible.includes(id))) return reject("part-not-visible");
        if (type === "annotate" && (!command.parts.length || !string(command.text, 1000))) return reject("invalid-annotation");
        session = { ...session, focus: [...command.parts] };
        if (type === "annotate") messages.push({ text: command.text });
        break;
      }
      case "set-control": {
        const next = transition(base, session, { type: "control", control: command.control, value: command.value });
        if (!next) return reject("control-value-unavailable");
        session = next;
        break;
      }
      case "revisit": {
        const next = transition(base, session, { type: "revisit", beat: command.beat });
        if (!next) return reject("beat-not-visited");
        session = next;
        navigated = true;
        break;
      }
      case "jump": {
        const to = target(command.beat);
        if (!to || to.type === "branch") return reject("unknown-visible-beat");
        session = { ...session, focus: undefined, history: [...session.history, state],
          current: enterBeat(course, to.id, state.skills, state.misconceptions) };
        navigated = true;
        break;
      }
      case "add-beat": {
        const after = target(command.after);
        const { id, title, text } = command;
        if (!after?.next || typeof id !== "string" || !/^[a-z][a-z0-9-]{0,49}$/.test(id) || target(id) ||
            !string(title, 200) || !string(text, 4000)) return reject("invalid-new-beat");
        writeBeats({
          [after.id]: { ...after, next: id },
          [id]: { id, type: "explain", intent: title, title, text, next: after.next },
        });
        topology = edited = true;
        break;
      }
      case "patch-beat": {
        const to = target(command.beat);
        const patch = command.patch;
        if (!to || to.type === "branch" || !patch || typeof patch !== "object" || Array.isArray(patch) ||
            !Object.keys(patch).length || !Object.entries(patch).every(([key, value]) =>
              ["title", "text", "hint"].includes(key) && string(value, key === "title" ? 200 : 4000))) return reject("invalid-prose-patch");
        writeBeats({ [to.id]: { ...to, ...patch } });
        edited = true;
        break;
      }
      case "set-next": {
        const from = target(command.beat);
        const to = target(command.next);
        if (!from?.next || !to || from.id === to.id) return reject("invalid-next-beat");
        writeBeats({ [from.id]: { ...from, next: to.id } });
        topology = edited = true;
        break;
      }
      default: return reject("unsupported-command");
    }
  }
  if (topology || navigated) {
    const course = activeCourse(base, session);
    const beats = new Map(Object.entries(course.beats));
    try {
      if (topology) checkMasteryRoutes(course.start, beats, { content: course });
      for (const current of [...(topology ? session.history : []), session.current]) {
        checkMasteryRoutes(current.id, beats, { content: course, current });
      }
    } catch {
      return fail(-1, "turn", "invalid-lesson-routes");
    }
  }
  return { session, messages, navigated, edited };
}
export function replayLesson(course, events) {
  let session = startSession(course);
  for (const event of events) {
    if (!event || typeof event !== "object") return null;
    session = transition(course, session, event);
    if (!session) return null;
  }
  return session;
}
export function figurePose(figure, pose, values, cue) {
  const scene = cue?.scene ?? pose.scene;
  const layers = { ...pose.layers, ...cue?.layers };
  const hidden = new Set(Object.entries(figure.layers ?? {}).filter(([id]) => layers[id] === false).flatMap(([, parts]) => parts));
  return {
    scene,
    layers,
    parts: (figure.scenes?.[scene] ?? []).filter(id => !hidden.has(id)),
    values: { ...pose.values, ...values },
    highlight: cue?.highlight ?? pose.highlight ?? [],
  };
}
