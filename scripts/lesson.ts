type ControlGesture = { type: "click" } | { type: "drag"; by: [number, number] } |
  { type: "fill" | "choose"; value: string } | { type: "press"; key: string } | { type: "hover" };

export type Control = { gesture?: ControlGesture } & (
  | { id: string; label: string; type: "range"; min: number; max: number; step: number; initial: number; unit?: string }
  | { id: string; label: string; type: "toggle"; initial: boolean }
  | { id: string; label: string; type: "text"; initial: string; maxLength?: number; samples?: string[]; editor?: boolean }
  | { id: string; label: string; type: "select"; initial: string; options: {value: string; label: string}[] }
);

export type GoalCondition = { control: string } & (
  | { equals: number | boolean | string; between?: never }
  | { equals?: never; between: [number, number] }
);
export type Goal = GoalCondition | { all: GoalCondition[] } | {
  expression: string;
  variables: Record<string, string>;
  between: [number, number];
  sample: Record<string, number>;
};
export type Choice = { label: string; correct: boolean; feedback: string; misconception?: string };
export type Response = { label: string; correctFeedback: string; wrongFeedback: string; samples: [string, string] } &
  ({ values: string[] } | { between: [number, number] });
export type Reflection = { label: string; review: string; sample: string };
export type Cue = { at: number; highlight?: string[]; anchor?: string; scene?: string; layers?: Record<string, boolean> };
export type Value = number | { control: string; scale?: number; offset?: number };
export type Shape =
  | { type: "line"; x1: Value; y1: Value; x2: Value; y2: Value }
  | { type: "rect"; x: Value; y: Value; width: Value; height: Value }
  | { type: "circle"; cx: Value; cy: Value; r: Value }
  | { type: "polygon"; points: [Value, Value][] }
  | { type: "text"; x: Value; y: Value; label: string };

export type Part = Shape & { id: string; tone: "ink" | "accent" | "muted" };
export type Figure = { title: string; layers?: Record<string, string[]> } & (
  | { kind: "svg"; controls: string[]; scenes: Record<string, string[]>; viewBox: [number, number, number, number]; parts: Part[] }
  | { kind: "html"; controls: string[]; scenes: Record<string, string[]>; file: string }
  | { kind: "image"; file: string }
);
export type FigurePose = { id: string; scene?: string; values?: Record<string, number | boolean | string>; highlight?: string[]; layers?: Record<string, boolean> };

export type BeatText = {
  title: string;
  text: string;
  hint?: string;
  figure?: FigurePose;
  layout?: "wide";
  audio?: string;
  narration?: string;
  captions?: { start: number; end: number; text: string }[];
  cues?: Cue[];
};

type BeatBase = { id: string; intent: string };
type VisibleBeat = BeatBase & { visual?: string; oneScreen?: true };
export type ReadingCheck = { reading: string; settings: Record<string, number | string | boolean>; between: [number, number] };
export type Explain = VisibleBeat & { type: "explain"; next: string; autoAdvance?: "audio" };
export type Explore = VisibleBeat & { type: "explore"; next: string; goal?: Goal; readingChecks?: ReadingCheck[] };
export type Question = VisibleBeat & { type: "mcq"; next: string; onWrong: string; grants?: string[]; misconceptions?: Record<string, string> };
export type FreeResponse = VisibleBeat & { type: "free-response"; next: string; onWrong: string; grants?: string[] };
export type Reflect = VisibleBeat & { type: "reflect"; next: string };
export type Branch = BeatBase & { type: "branch"; ifMet: string; ifMissing: string } & ({ skill: string; misconception?: never } | { skill?: never; misconception: string });
export type End = VisibleBeat & { type: "end" };
export type BeatPlan = Explain | Explore | Question | FreeResponse | Reflect | Branch | End;

export type Plan = {
  version: 1;
  id: string;
  title: string;
  language: string;
  start: string;
  summary: string;
  objectives: { id: string; text: string }[];
  sourceUnitIds?: string[];
  acts: { id: string; objectiveIds: string[]; sourceUnitIds?: string[]; beats: BeatPlan[] }[];
};

export type BeatContent = BeatText & {
  controls?: Control[];
  goalGestures?: { control: string; gesture: ControlGesture }[];
  choices?: Choice[];
  response?: Response;
  reflection?: Reflection;
};
export type Content = { labels?: Record<string, string>; beats: Record<string, BeatContent>; figures: Record<string, Figure>; tutor: { brief: string; fallback: string } };

export const explain = (beat: Omit<Explain, "type">, text: BeatText) => ({ ...beat, ...text, type: "explain" as const });
export const explorable = (beat: Omit<Explore, "type">, text: BeatContent & { controls: Control[] }) => ({ ...beat, ...text, type: "explore" as const });
export const mcq = (beat: Omit<Question, "type">, text: BeatText & { choices: Choice[] }) => ({ ...beat, ...text, type: "mcq" as const });
export const freeResponse = (beat: Omit<FreeResponse, "type">, text: BeatText & { response: Response }) => ({ ...beat, ...text, type: "free-response" as const });
export const reflect = (beat: Omit<Reflect, "type">, text: BeatText & { reflection: Reflection }) => ({ ...beat, ...text, type: "reflect" as const });
export const branch = (beat: Branch) => ({ ...beat, type: "branch" as const });
export const finish = (beat: Omit<End, "type">, text: BeatText) => ({ ...beat, ...text, type: "end" as const });
export type Beat = ReturnType<typeof explain | typeof explorable | typeof mcq | typeof freeResponse | typeof reflect | typeof branch | typeof finish>;

export function nextTargets(beat: BeatPlan): string[] {
  switch (beat.type) {
    case "explain":
    case "explore":
    case "reflect": return [beat.next];
    case "mcq": return [beat.next, beat.onWrong, ...Object.values(beat.misconceptions ?? {})];
    case "free-response": return [beat.next, beat.onWrong];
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
      case "free-response": return freeResponse(beat, { ...text, response: text.response! });
      case "reflect": return reflect(beat, { ...text, reflection: text.reflection! });
      case "end": return finish(beat, text);
    }
  });
  return {
    version: plan.version,
    id: plan.id,
    title: plan.title,
    summary: plan.summary,
    language: new Intl.Locale(plan.language).toString(),
    start: plan.start,
    objectives: plan.objectives.map(objective => objective.text),
    figures: content.figures,
    tutor: content.tutor,
    labels: content.labels,
    beats: Object.fromEntries(beats.map(beat => [beat.id, beat])),
  };
}
