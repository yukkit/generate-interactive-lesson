# Structured generation and browser verification

Use Node.js 24, then install the locked dependencies with `npm ci` and the headless browser with `npx playwright install chromium`. Set `LESSON_CHROMIUM` to an existing Chromium executable if appropriate.

```sh
node scripts/browser.mjs plan.json content.json storyboard/
node scripts/generate.mjs request.json new-output-directory --adapter /path/to/authorized-adapter.mjs
```

The browser verifier writes findings grouped by mechanics, pedagogy, cohesion and visual progression, plus an event trace to an ending. It visits every visible beat on desktop and phone widths, checks individual controls and combined goal states, looks for missing drawings and clipped or overlapping labels, and checks audio cue durations, and can save a storyboard for each beat and cue. Errors fail verification. Warnings identify reviewable instructional or visual choices. The original plan/build commands remain available for drafting and static validation.

## Request and stages

```json
{
  "language": "zh-Hant",
  "objective": "讓中學生用力矩解釋槓桿平衡",
  "audience": "初中",
  "source": [{"id":"balance","text":"平衡時支點兩邊的力矩大小相同。"}],
  "images": ["lever.png"]
}
```

Images are optional local PNG, JPEG, or WebP files in the request directory. Number any source sections the lesson is expected to cover with stable lowercase ids. The planner assigns each one to an act. Figure blueprints include a `probes` map keyed by scene, with representative values for each control. The pipeline renders the scene and layer probes before sending the accepted figure contract to act writers. Optional `approvedPlan` skips planning when the teacher has already confirmed a `plan.json` that covers those units. The same plan/content contract applies when a single Codex session writes the lesson manually.

Model scheduling and repair are explicit. Planning is followed by a figure blueprint, self-contained figure generation and up to three parallel act writers. Assembly checks ownership and renders the course. A figure critic sees source and rendered frames and may route a repair to the blueprint or figure implementation. Act errors go to the owning writer. The editor makes prose patches; the reviewer may additionally revise figure code, poses, and cues. A failed revision leaves the last verified lesson available. The published directory includes the HTML, editable inputs, storyboard, replay path and validation trace.

For advanced figures, a blueprint declares scenes, layers, named parts and controls. The `2d` and `3d` modes use a fixed HTML scaffold and a `render(state, api)` function. The 3D scaffold provides perspective projection for authored geometry. Declarative SVG uses the same figure state. The scaffold also provides `api.evaluate(expression, variables)` for numeric learner formulas. It supports basic arithmetic and common functions without running the supplied text as JavaScript. Use explicit multiplication, for example `2*x+1`. Nothing inside an independent figure changes the course state directly. The standard learner controls belong to the player.

## Language and provider

Set the lesson language as a BCP 47 tag. Every generation, review, correction and optional narration call receives that tag. Text from the source can be translated into the requested lesson language while preserving meaning and notation. The teacher's conversation may use a different language. English, Simplified Chinese and Traditional Chinese have bundled player labels. For other languages the tutor stage returns the complete translated `labels` map.

An adapter is a trusted local module with default export `{ generate, narrate? }`. `generate({ stage, language, instructions, context, images, previous, failures })` returns the requested JSON object. Images carry a name, MIME type and base64 data. The authoring contract and the stage-specific response shape are supplied in each request. Tests use an in-process adapter with no model calls. For an authorized OpenAI-compatible Chat Completions provider, use `scripts/providers/openai-compatible.mjs` and specify `LESSON_CHAT_URL`, `LESSON_CHAT_MODEL`, and any applicable `LESSON_CHAT_KEY` in the provider environment.

To synthesize narration, opt in with `"narration": true` and supply a narrator. Its `narrate({ language, text, beat, cues })` returns `{ data: Uint8Array, extension, cues? }`. Extensions are mp3, wav, ogg or m4a. Return timed cues where appropriate. The stock chat adapter only handles authoring and review. A manually authored lesson can bundle locally provided audio.

## Platform runtime tutor

The standalone player uses offline help. During platform packaging, call `compileLesson(plan, content, { root, tutorOrigin })` with the exact origin of the teacher/student platform. The lesson must be embedded in that platform. The host uses the current learner's normal identity, authorization and session to implement its tutor callback. Keep model keys and tutor permissions at the platform boundary.

```js
import { attachLessonTutor } from "./scripts/tutor-host.mjs";

const detach = attachLessonTutor(iframe, {
  origin: lessonFrameOrigin,
  lessonId: trustedPlan.id,
  language: trustedPlan.language,
  brief: trustedContent.tutor.brief,
  ask: ({ lessonId, language, brief, question, observation, refused, signal }) =>
    platformTutor({ lessonId, language, brief, question, observation, refused, signal }),
});
```

Use the actual frame origin, or the string `"null"` for an opaque sandbox. The helper validates the frame window and origin and cancels a pending request when the frame reloads or detaches. The platform treats learner-provided observation as context and takes course facts and answer policy from trusted materials. The callback returns a localized `{ text, commands? }`.

| Command | Fields | Engine action |
| --- | --- | --- |
| `set-control` | `control, value` | Set a control in the current beat if the value is admissible. |
| `focus` | `parts` | Highlight named parts visible in the current figure. |
| `annotate` | `parts, text` | Highlight named visible parts and present localized explanatory text. |
| `revisit` | `beat` | Restore a previously visited beat from the current session. |
| `explain` | `title, text` | Show a temporary explanation without changing the course topology. |

The engine rejects invalid commands and reports reasons in the next observation. A pending response becomes stale if the learner navigates away. This protocol requires the platform's actual tutor implementation to respond to questions.
