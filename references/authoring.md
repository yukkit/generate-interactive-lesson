# Interactive lesson authoring

The workflow follows [LessonWorld §§3.1–3.2](https://lessonworld.fly.dev/paper.pdf#page=4) and [Appendix D](https://lessonworld.fly.dev/paper.pdf#page=22). The included TypeScript DSL and browser engine are independent implementations. The portable lesson includes authored help and optional prerecorded audio. See [local tools and platform integration](pipeline.md) for verification, the teacher editor, and the host tutor bridge.

## Build

Use Node.js 24 or newer. Paths below are relative to the Skill directory.

```sh
node scripts/build.mjs plan /path/to/plan.json
node scripts/build.mjs build /path/to/plan.json /path/to/content.json /path/to/lesson.html
```

Keep content and its media in the same directory or descendant directories. Export to a distinct file so the independent figure remains editable. A failed build preserves the prior HTML. The compiler merges plain data through the constructors in `scripts/lesson.ts`.

## Plan

Use `version: 1`, a lowercase hyphenated `id`, `title`, `summary`, a BCP 47 `language` tag, and the starting beat id in `start`. List `objectives` as `{ id, text }`. Each act has `{ id, objectiveIds, beats }`. Assign every objective to exactly one act. Use `en`, `zh-Hans`, or `zh-Hant` for matching player labels. For other tags provide all player strings in `content.labels` using the keys in `scripts/runtime.mjs`. Set the teaching language independently from the teacher conversation. Optional `sourceUnitIds` list units assigned exactly once using each act’s `sourceUnitIds`.

Each beat has `id`, `type`, and a short `intent`. The starting beat and transitions express the author's chosen sequence. Types and additional plan fields:

| Type | Fields | Behavior |
| --- | --- | --- |
| `explain` | `next`, optional `autoAdvance: "audio"` | Display prose and advance on Continue or when supplied narration ends. |
| `explore` | `next`, optional `goal` | Update the figure on controlled input. A goal gates Continue. Without a goal, learners can continue at any time. |
| `mcq` | `next`, `onWrong`, optional `grants` and `misconceptions` mapping ids to detour targets | Show selected feedback. A correct response grants the listed skill ids and advances. The wrong path leads back to this question. |
| `free-response` | `next`, `onWrong`, optional `grants` | Accept a written answer. Show feedback according to an authored text answer or numeric interval. |
| `reflect` | `next` | Accept a written interpretation or argument and show guidance for self-review. The learner then continues. |
| `branch` | `skill` or `misconception`, `ifMet`, `ifMissing` | Send the learner to a visible beat based on an earned skill or a recorded error. |
| `end` | | Show a summary and offer a restart. |

On forward navigation, the player carries skill and misconception flags and initializes the next beat with its own control values and a fresh answer. When later steps need the learner's actual measurements, markings, or draft, keep those steps within one custom HTML activity in a single beat or use a standalone HTML workspace. Verify that the learner's actual work stays available as the task advances.

Add `visual` to a visible beat when the figure has a teaching purpose worth specifying. Describe what students should see, do, or compare. Across beats, reveal a new relationship, hold a quantity fixed, or show the same result in a different representation when that helps. The beat needs a figure when a visual purpose is planned.

Set `oneScreen: true` on each visible beat designed to fit a desktop screen, including the title and instructions, primary controls, evidence, navigation, and feedback or Continue. The browser verifier checks marked beats at 1280 × 720 and saves viewport screenshots when requested. Omit the field for beats that intentionally scroll. Use the default side-by-side arrangement when the figure and controls fit well together. Split a dense beat if the required elements cannot fit at readable sizes.

The planner can set `readingChecks` on an `explore` beat with an HTML figure. Each check names a reading, the settings to apply to this beat's controls, and a closed interval computed from the source or concept. Other controls keep their defaults. These checks verify the figure and do not gate learners. Set them before writing the figure.

```json
[
  {"reading": "area", "settings": {"angle": 90}, "between": [1, 1]},
  {"reading": "area", "settings": {"angle": -90}, "between": [1, 1]},
  {"reading": "vertical", "settings": {"angle": -90}, "between": [-1, -1]}
]
```

Mark one visible numeric DOM or SVG node per reading with a matching `data-lesson-reading` attribute. Keep units and labels in adjacent nodes. The browser checks the displayed number at each setting on desktop and phone widths. The optional figure scaffold acknowledges the rendered settings. An independent HTML figure can do the same after drawing by setting `element.dataset.lessonReadingState = JSON.stringify([pose.epoch, pose.values])`. Review the drawing for geometric accuracy and alignment with the teaching intent.

A goal uses `{control, equals}` for an exact value, `{control, between:[min,max]}` for an inclusive slider range, or `{all:[...]}` for several distinct controls.

To accept any settings that produce a desired result, define a calculated goal. Use the same equation and units in the figure and the gate. For example, `D` is measured in meters, `d` in millimeters, and the result below is fringe spacing in millimeters at a wavelength of 600 nm.

```json
{
  "expression": "0.6 * D / d",
  "variables": {"D": "screen-distance", "d": "slit-gap"},
  "between": [5.95, 6.05],
  "sample": {"screen-distance": 4, "slit-gap": 0.4}
}
```

Variable names use letters and bind to range controls on that beat. Expressions support ordinary arithmetic, parentheses, powers, `pi`, and `sin`, `cos`, `tan`, `sqrt`, `abs`, `exp`, and `log`. The inclusive interval allows for measurement precision. The sample supplies a playable value for each bound control so verification can reach the goal. At playback the gate checks the result for the learner's own settings. When designing a multi-solution challenge, test at least two successful settings and an unsuccessful one.

The engine validates a teaching beat and reachable ending. Use explanation alone when it suits the material. For graded checkpoints, choose `mcq` or `free-response` with a numeric interval or authored equivalent answers. A correct answer uses `next`. A wrong answer uses `onWrong` or the matching misconception detour and returns to the checkpoint for another attempt. Use `explore` goals for observable outcomes and `reflect` for ungraded self-review. Planning owns transitions, skill grants, and goal values.

## Practice a procedure

When learners need to carry out a procedure, give them a task with an observable completion condition. At a meaningful decision, let them inspect a reading, artifact, or current state and choose what to do. A small indicator, preview, or editable artifact can represent the part of the operation that matters. Use the teaching material to decide which operation and consequence to model.

Plan a plausible mistake and show the resulting condition in the activity. In a data-cleaning exercise, a filter that removes valid rows can display the changed row count and examples of excluded rows. Feedback names the consequence and points to a check or correction the learner can carry out. Where the procedure permits local repair, keep earlier valid work and update results that depend on the corrected step. Award progress when the learner meets the task conditions.

Use locally checked goals and retry paths when the existing player can represent the task. Keep closely coupled actions and their consequences in one figure or scene when learners need to inspect and correct them in place. In the browser, try the plausible mistake, check its visible consequence and completion state, then correct it and finish. Check that the repair preserves any earlier work it should keep.

## Content

Use top-level `beats`, `figures`, and `tutor`. The last field contains `{ brief, fallback }`. Write a subject-matter brief with established facts, what the diagrams can show, and the limits of the lesson. Write the fallback as short actionable help. A beat's `hint` overrides the fallback while that beat is displayed.

Key `beats` by id. For each visible beat supply `title` and `text`, and optionally `hint`, `figure`, `narration`, `audio`, and `cues`. Set `layout: "wide"` when the diagram or apparatus needs the full lesson width. It stacks the instructions, figure, and controls, so verify the combined height for a beat marked `oneScreen`. Plain text preserves line breaks. For `mcq`, write `choices` with `{ label, correct, feedback }` for each choice and exactly one correct answer. Wrong choices may add a declared `misconception` id. For `explore`, declare one or more `controls`:

- Range uses `{ id, label, type: "range", min, max, step, initial, unit? }`.
- Toggle uses `{ id, label, type: "toggle", initial }`. Its initial and goal values are booleans.
- Text uses `{ id, label, type: "text", initial, maxLength?, samples? }`. Select uses `{ id, label, type: "select", initial, options: [{ value, label }] }`. Use an HTML figure for either, for example a curve that reacts to a typed expression. Supply valid alternate text in `samples` so browser verification can exercise free-form controls without guessing what belongs in the input.

For `free-response`, supply a `response` with a localized input `label`, `correctFeedback`, `wrongFeedback`, and two string `samples`, one correct and one incorrect. Use `between: [min, max]` for an inclusive numeric answer or `values: ["answer", "equivalent answer"]` for short text. Numeric input accepts a decimal point or comma and optional scientific notation. Put the units in the input label.

For `reflect`, supply `reflection: { label, review, sample }`. Write review criteria or a worked example the learner can use on their own response. The sample drives verification and stays out of the learner's interface. A response can span several lines and contain up to 2,000 characters.

A beat's `figure` selects `{ id, scene, values?, highlight?, layers? }`. Use `values` for controls fixed in this beat. Student controls get defaults from their own `initial` fields. `highlight` lists named parts visible in the selected scene. Optional local `.mp3`, `.wav`, `.ogg`, or `.m4a` narration can use increasing `{ at, highlight?, scene?, layers?, anchor? }` cues, with `at` in seconds. When an anchor is supplied it must appear in the narration text. Confirm cue alignment using the actual recording.

## Figure contract

Each figure has an accessible `title`. Interactive figures can declare `layers` mapping names to part ids. A pose or cue sets a layer to false to hide it. Select one representation:

- **Image.** `{ kind: "image", title, file }` embeds a local raster image or SVG. A beat's pose uses `{ id }`. Use this for a reference figure without controls.
- **Declarative SVG.** `{ kind: "svg", title, controls, scenes, viewBox, parts }`. `controls` lists control ids, `scenes` maps scene ids to visible part ids, and `viewBox` is `[x, y, width, height]`. Parts have `id`, `type`, `tone` (`ink`, `accent`, or `muted`), and the shape fields shown in the triangle example. Supported parts are line, rect, circle, polygon, and text. A coordinate can be a number or `{ control, scale?, offset? }`. Toggles evaluate to 0/1 in bindings.
- **Independent HTML.** `{ kind: "html", title, controls, scenes, file }`. Supply a UTF-8, self-contained HTML file. The player renders it in its own sandboxed iframe. An embedding host must allow an about:srcdoc child for this figure mode. Standalone playback already permits it. Network access, form submissions, and external navigation are outside the figure contract. Include inline code and styles, and embed local visual assets. On a message from `window.parent` with `type: "lesson-figure-state"`, render from `{ scene, values, parts, layers, highlight }`. Treat these as the full current pose, including after going back or restarting. Match `scenes` to what the page actually draws.

For a smaller HTML figure draft, use `figureDocument("2d", body, code)` or `figureDocument("3d", body, code)` from `scripts/figure.mjs`. Supply an HTML fragment and a script defining `render(state, api)`. The scaffold handles the state message and provides `api.stage`, `api.svg`, `api.evaluate` for numeric expressions, and `api.project` for the 3D mode. To check a figure before writing the full lesson, call `verifyFigureDrafts(figures, blueprint, { root, language })` from `scripts/browser.mjs`. In the blueprint, give each figure a `probes` map from scene names to fixed control values for preview.

### Figure gestures

Give a control a `gesture` when its input is part of an HTML figure. The player omits its own control and checks the values received from the figure against the same type, range, and goal. The figure owns event handling and presentation.

1. Put `data-lesson-control="CONTROL_ID"` on the handle students actually use. In the pose, `interactive` lists which handles accept input on this beat.
2. Use `api.change(id, value, pose.epoch)` with the figure scaffold. For independent HTML, send `parent.postMessage({type: "lesson-figure-control", epoch: pose.epoch, control: id, value}, "*")`. The epoch identifies the visit. Capture it at the start of a gesture, especially when the handle uses pointer capture or asynchronous work. Render previews locally and commit once per completed drag.
3. Declare a representative gesture on the control for the browser verifier. The options are `{type: "click"}`, `{type: "hover"}`, `{type: "drag", by: [x, y]}` (offset as fractions of the frame), `{type: "press", key: "ArrowRight"}`, and `{type: "fill", value: "2*x"}`. Pick an action that changes the control from its initial value. Maintain a keyboard path to equivalent interactions.

The verifier checks the gesture at both supported viewport sizes and fails when the course receives no valid change. For a gated beat, it also tries the goal on the live UI. If the representative gestures alone do not reach the goal, add `goalGestures: [{control, gesture}]` to the beat's content with the steps that do.

## Browser review

Open the exported file directly or serve it on a temporary local origin. Inspect the initial, extreme, and goal poses. When present, check the gate on either side of its target, a graded checkpoint's remediation path, and the guidance shown after submitting a reflection. For skill branches, check both arms. Test keyboard controls, narrow width, and any cue-driven highlight. If the prose names a figure part, confirm that it is visible in the corresponding pose. Back and restart restore coherent state. The player remembers progress where browser storage is available.

To repair a late problem, keep the last working HTML, edit the owning beat or figure, rebuild, and repeat the affected routes. Publish the final file only after it passes. The browser checks establish behavior and layout. Check educational accuracy directly against the source material.

Run `node scripts/benchmark.mjs` to check the repository's structured lesson test fixtures, or pass directories containing `plan.json` and `content.json` to check a chosen set. The JSON report records gesture coverage, replay reachability, and findings per lesson. It is a local behavioral benchmark. For LessonBench-style comparisons, use the same source and interaction specification for every system, randomize candidate order, and separate automated behavior from ratings of fidelity and teaching quality. See [LessonWorld §4 and Appendices B–C](https://lessonworld.fly.dev/paper.pdf#page=5).
