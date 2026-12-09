export type Control =
  | { id: string; label: string; type: "range"; min: number; max: number; step: number; initial: number; unit?: string }
  | { id: string; label: string; type: "toggle"; initial: boolean };

export type Goal = { control: string; equals: number | boolean };
export type Choice = { label: string; correct: boolean; feedback: string };
export type Cue = { at: number; highlight: string[] };
export type Value = number | { control: string; scale?: number; offset?: number };
export type Shape =
  | { type: "line"; x1: Value; y1: Value; x2: Value; y2: Value }
  | { type: "rect"; x: Value; y: Value; width: Value; height: Value }
  | { type: "circle"; cx: Value; cy: Value; r: Value }
  | { type: "polygon"; points: [Value, Value][] }
  | { type: "text"; x: Value; y: Value; label: string };

export type Part = Shape & { id: string; tone: "ink" | "accent" | "muted" };
export type Figure = { title: string } & (
  | { kind: "svg"; controls: string[]; scenes: Record<string, string[]>; viewBox: [number, number, number, number]; parts: Part[] }
  | { kind: "html"; controls: string[]; scenes: Record<string, string[]>; file: string }
  | { kind: "image"; file: string }
);
export type FigurePose = { id: string; scene?: string; values?: Record<string, number | boolean>; highlight?: string[] };

export type BeatText = {
  title: string;
  text: string;
  hint?: string;
  figure?: FigurePose;
  audio?: string;
  cues?: Cue[];
};

type BeatBase = { id: string; intent: string };
export type Explain = BeatBase & { type: "explain"; next: string };
export type Explore = BeatBase & { type: "explore"; next: string; goal: Goal };
export type Question = BeatBase & { type: "mcq"; next: string; onWrong: string; grants?: string[] };
export type Branch = BeatBase & { type: "branch"; skill: string; ifMet: string; ifMissing: string };
export type End = BeatBase & { type: "end" };
export type BeatPlan = Explain | Explore | Question | Branch | End;

export type Plan = {
  version: 1;
  id: string;
  title: string;
  language: string;
  start: string;
  summary: string;
  objectives: { id: string; text: string }[];
  acts: { id: string; objectiveIds: string[]; beats: BeatPlan[] }[];
};

export type BeatContent = BeatText & { controls?: Control[]; choices?: Choice[] };
export type Content = { beats: Record<string, BeatContent>; figures: Record<string, Figure>; tutor: { brief: string; fallback: string } };

export const explain = (beat: Omit<Explain, "type">, text: BeatText) => ({ ...beat, ...text, type: "explain" as const });
export const explorable = (beat: Omit<Explore, "type">, text: BeatText & { controls: Control[] }) => ({ ...beat, ...text, type: "explore" as const });
export const mcq = (beat: Omit<Question, "type">, text: BeatText & { choices: Choice[] }) => ({ ...beat, ...text, type: "mcq" as const });
export const branch = (beat: Omit<Branch, "type">) => ({ ...beat, type: "branch" as const });
export const finish = (beat: Omit<End, "type">, text: BeatText) => ({ ...beat, ...text, type: "end" as const });
export type Beat = ReturnType<typeof explain | typeof explorable | typeof mcq | typeof branch | typeof finish>;

export function nextTargets(beat: BeatPlan): string[] {
  switch (beat.type) {
    case "explain":
    case "explore": return [beat.next];
    case "mcq": return [beat.next, beat.onWrong];
    case "branch": return [beat.ifMet, beat.ifMissing];
    case "end": return [];
  }
}

export function assemble(plan: Plan, content: Content) {
  const beats = plan.acts.flatMap(act => act.beats).map(beat => {
    if (beat.type === "branch") return branch(beat);
    const text = content.beats[beat.id];
    switch (beat.type) {
      case "explain": return explain(beat, text);
      case "explore": return explorable(beat, { ...text, controls: text.controls! });
      case "mcq": return mcq(beat, { ...text, choices: text.choices! });
      case "end": return finish(beat, text);
    }
  });
  return {
    version: plan.version,
    id: plan.id,
    title: plan.title,
    summary: plan.summary,
    language: plan.language,
    start: plan.start,
    objectives: plan.objectives.map(objective => objective.text),
    figures: content.figures,
    tutor: content.tutor,
    beats: Object.fromEntries(beats.map(beat => [beat.id, beat])),
  };
}
