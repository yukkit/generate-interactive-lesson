import { evaluateExpression } from "./expression.mjs";

export const UI_TEXT = {
  en: { next: "Continue", retry: "Review the hint", restart: "Start over", back: "Previous step", help: "Study help", right: "Correct", wrong: "Try again", ready: "Goal reached", waiting: "Meet the goal to continue", ask: "Ask the tutor", send: "Ask", busy: "Waiting for the tutor…", unavailable: "The tutor is unavailable. You can still use the study help.", close: "Close", observe: "Observe", explore: "Try it", checkpoint: "Check your thinking", remediate: "Try another way", recap: "Recap", objectives: "Learning goal", returnToQuestion: "Try the question again" },
  "zh-Hans": { next: "继续", retry: "查看提示", restart: "重新开始", back: "上一步", help: "学习提示", right: "答对了", wrong: "再想一想", ready: "已达成目标", waiting: "完成操作目标后继续", ask: "问导师", send: "提问", busy: "正在等待导师回复…", unavailable: "导师暂时不可用，你仍可以查看学习提示。", close: "关闭", observe: "先观察", explore: "动手试一试", checkpoint: "想一想", remediate: "换个方法", recap: "回顾", objectives: "学习目标", returnToQuestion: "回到原题再试" },
  "zh-Hant": { next: "繼續", retry: "查看提示", restart: "重新開始", back: "上一步", help: "學習提示", right: "答對了", wrong: "再想一想", ready: "已達成目標", waiting: "完成操作目標後繼續", ask: "問導師", send: "提問", busy: "正在等待導師回覆…", unavailable: "導師暫時無法回覆，你仍可以查看學習提示。", close: "關閉", observe: "先觀察", explore: "動手試一試", checkpoint: "想一想", remediate: "換個方法", recap: "回顧", objectives: "學習目標", returnToQuestion: "回到原題再試" },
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
export function transition(course, session, event) {
  const state = session.current;
  const beat = course.beats[state.id];
  switch (event.type) {
    case "restart": return startSession(course);
    case "back": {
      const previous = session.history.at(-1);
      return previous ? { current: previous, history: session.history.slice(0, -1) } : null;
    }
    case "revisit": {
      const index = session.history.findLastIndex(item => item.id === event.beat);
      return index < 0 ? null : { current: session.history[index], history: session.history.slice(0, index) };
    }
    case "control": {
      const control = beat.controls?.find(item => item.id === event.control);
      return controlAccepts(control, event.value) ?
        { ...session, current: { ...state, values: { ...state.values, [control.id]: event.value } } } : null;
    }
    case "answer":
      return beat.type === "mcq" && state.answer === null && Number.isInteger(event.index) && beat.choices[event.index] ?
        { ...session, current: { ...state, answer: event.index } } : null;
    case "advance": {
      if (beat.type === "end" || (beat.type === "explore" && !atGoal(beat, state)) || (beat.type === "mcq" && state.answer === null)) return null;
      let target = beat.next;
      let { skills, misconceptions } = state;
      if (beat.type === "mcq") {
        const choice = beat.choices[state.answer];
        if (choice.correct) {
          skills = [...new Set([...skills, ...(beat.grants ?? [])])];
          misconceptions = misconceptions.filter(id => !Object.hasOwn(beat.misconceptions ?? {}, id));
        } else {
          target = beat.misconceptions?.[choice.misconception] ?? beat.onWrong;
          if (choice.misconception) misconceptions = [...new Set([...misconceptions, choice.misconception])];
        }
      }
      return { current: enterBeat(course, target, skills, misconceptions), history: [...session.history, state] };
    }
    default: return null;
  }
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
