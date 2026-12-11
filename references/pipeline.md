# Local authoring tools and browser verification

Use Node.js 24, then install the locked dependencies with `npm ci` and the headless browser with `npx playwright install chromium`. Set `LESSON_CHROMIUM` to an existing Chromium executable if appropriate.

The current Agent reads the source and writes the plan, lesson text, exercises, and figures using the [authoring contract](authoring.md). Embed original diagrams as local image figures when students need to inspect the source. Set the lesson's BCP 47 language tag and keep learner-facing text, feedback, and figure labels in the same language. The player provides English, Simplified Chinese, and Traditional Chinese labels. For other languages, supply the localized labels in the content.

```sh
node scripts/build.mjs plan plan.json
node scripts/browser.mjs plan.json content.json storyboard/
node scripts/build.mjs build plan.json content.json lesson.html
```

The browser verifier visits every visible beat at desktop and phone widths using desktop input. It exercises declared gestures, checks visible readings against planned expectations, validates learner routes, and writes findings and a replay to standard output. For `oneScreen: true` beats it checks the required content and actions at 1280 × 720 without scrolling, using a playable entry route and sampled interaction and answer states. Pass a storyboard directory to keep rendered frames at both widths. Marked desktop beats capture the viewport. The report records the viewport width for each frame. Phone-width filenames carry a width prefix.

Use the report for behavior and layout. For an iPad target, also open the final export at the intended tablet size and orientation and exercise its key actions with touch. Follow the [lesson review](../SKILL.md#review-and-verify) to check teaching accuracy and how learners use the result of each core action. Fix the affected beat or figure and re-run verification before publishing.

For independently authored chapters, use the [long-course workflow](long-course.md) to check source coverage, track reviewed revisions, and build the complete offline course.

## Edit a lesson in the browser

```sh
node scripts/edit.mjs /path/to/lesson-package /path/to/new-revision
```

Open the printed loopback URL. Pick a step to preview it and edit its wording, feedback, or accepted short answers. When you make a choice with its own remediation route correct, that route moves to the former correct choice. Update a figure caption or replace a packaged image or HTML figure. Replacing a shared figure affects every step that uses it. Replacement HTML uses the same figure state and control contract.

Choose **Verify and save copy** to run the browser checks and export a new directory with `lesson.html`, editable sources, a storyboard, and the verification report. The source package remains available. A failed check keeps the draft in the current browser tab so it can be corrected. Use the new package as the source for another revision. Stop the editor with Ctrl+C when finished.

## Platform runtime tutor

Use the same compiled lesson for different agents. When packaging an embedded lesson, pass the hosting platform origin as `tutorOrigin` to `compileLesson(plan, content, { root, tutorOrigin })`. The host owns agent selection and credentials.

```js
import { attachLessonTutor, createHttpTutorAgent } from "./scripts/tutor-host.mjs";

const detach = attachLessonTutor(iframe, {
  origin: lessonFrameOrigin,
  lessonId: trustedPlan.id,
  language: trustedPlan.language,
  brief: trustedContent.tutor.brief,
  ask: createHttpTutorAgent("/api/lesson-tutor"),
});
```

Use the lesson frame's actual origin, or `"null"` for an opaque sandbox. For a local or SDK agent, supply an async `ask(request)` callback instead of the HTTP helper. Call `detach()` when leaving the lesson.

### Agent request and response

The HTTP helper sends one JSON POST per learner question. It passes the cancellation signal to `fetch`. The callback receives the same payload and an `AbortSignal`.

| Field | Value |
| --- | --- |
| `protocol`, `requestId` | `lesson-tutor/1` and a request identifier |
| `lessonId`, `language`, `brief` | Trusted lesson metadata and its teaching brief |
| `question` | The learner's question |
| `observation` | Current beat, control definitions and values, learner answer, skills, misconceptions, visible parts, visited beats and navigable beat summaries |
| `refused` | Index, command type and reason for the last rejected turn |
| `commands`, `responseSchema` | The command fields and a JSON Schema for structured output |

Return `{text, commands?}`. For an agent that only responds in prose, return `{text}`. The platform can select an agent by lesson, request or student session. Use authenticated platform context to load the teaching brief and identify the learner. Treat the question and observation as data when constructing the agent request.

| Command | Fields | Engine action |
| --- | --- | --- |
| `speak` | `text` | Add a line to the tutor response. |
| `explain` | `title, text` | Present a brief explanation alongside the lesson. |
| `focus` | `parts` | Highlight visible named figure parts. An empty list clears focus. |
| `annotate` | `parts, text` | Highlight the parts and add a tutor note. |
| `set-control` | `control, value` | Apply a valid input value and re-evaluate the goal. |
| `revisit` | `beat` | Restore a previously visited beat snapshot. |
| `jump` | `beat` | Navigate to an existing visible beat with current learner skills. |
| `add-beat` | `after, id, title, text` | Insert a supplemental explanation on a beat's forward route. |
| `patch-beat` | `beat, patch` | Update title, text or hint in this session. |
| `set-next` | `beat, next` | Change a forward route after checking endings and remediation. |
| `noop` | | Leave the lesson unchanged. |

Each turn applies its commands in order to a draft session. The player commits the whole batch after validation and saves accepted commands with the replay events. Invalid actions leave the prior state intact. Editing checks routes before publication to this learner's session. Starting over restores the authored course. Learner navigation and control changes cancel pending requests, and unmatched responses are ignored.

`speak` supplies text for the tutor transcript. A host that offers streaming output or tutor speech can handle presentation around its agent callback. The offline lesson provides authored study help and local narration where included.

### Narration and captions

Attach local WAV, MP3, OGG, or M4A narration through each beat's `audio` field. Caption entries use `{start, end, text}` in seconds and must be ordered without overlap. Supply short phrases or individual words. The player uses audio time for captions and figure cues, and offers a caption toggle and playback rate.

## Lesson comparison

Use the [lesson comparison workflow](lessonworld.md) to evaluate two finished lessons against the same teaching task.
