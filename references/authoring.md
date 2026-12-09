# Interactive lesson authoring

The workflow follows [LessonWorld §§3.1–3.2](https://lessonworld.fly.dev/paper.pdf#page=4) and [Appendix D](https://lessonworld.fly.dev/paper.pdf#page=22). The included TypeScript DSL and browser engine are independent implementations. The portable lesson includes authored help and optional prerecorded audio. See [pipeline and platform integration](pipeline.md) for automated stages and the host tutor bridge.

## Build

Use Node.js 24 or newer. Paths below are relative to the Skill directory.

```sh
node scripts/build.mjs plan /path/to/plan.json
node scripts/build.mjs build /path/to/plan.json /path/to/content.json /path/to/lesson.html
```

`examples/triangle/`, `examples/lever/`, and `examples/double-slit/` contain complete inputs. They use the same compiler and player. Keep content and its media in the same directory or descendant directories. Export to a distinct file so the independent figure remains editable. A failed build preserves the prior HTML. The compiler merges plain data through the constructors in `scripts/lesson.ts`.

## Plan

Use `version: 1`, a lowercase hyphenated `id`, `title`, `summary`, a BCP 47 `language` tag, and the starting beat id in `start`. List `objectives` as `{ id, text }`. Each act has `{ id, objectiveIds, beats }`. Assign every objective to exactly one act. Use `en`, `zh-Hans`, or `zh-Hant` for matching player labels. For other tags provide all player strings in `content.labels` using the keys in `scripts/runtime.mjs`. Set the teaching language independently from the teacher conversation. Optional `sourceUnitIds` list units assigned exactly once using each act’s `sourceUnitIds`.

Each beat has `id`, `type`, and a short `intent`. The starting beat and transitions express the author's chosen sequence. Types and additional plan fields:

| Type | Fields | Behavior |
| --- | --- | --- |
| `explain` | `next`, optional `autoAdvance: "audio"` | Display prose and advance on Continue or when supplied narration ends. |
| `explore` | `next`, optional `goal` | Update the figure on controlled input. A goal gates Continue. Without a goal, learners can continue at any time. |
| `mcq` | `next`, `onWrong`, optional `grants` and `misconceptions` mapping ids to detour targets | Show selected feedback. A correct response grants the listed skill ids and advances. The wrong path leads back to this question. |
| `branch` | `skill` or `misconception`, `ifMet`, `ifMissing` | Send the learner to a visible beat based on an earned skill or a recorded error. |
| `end` | | Show a summary and offer a restart. |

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

The engine validates a reachable ending and requires at least one explanation, one exploration with an operation goal, and one single-choice checkpoint. Wrong-answer paths must return to their checkpoint. Planning owns edges, skill grants, and goal values.

## Content

Use top-level `beats`, `figures`, and `tutor`. The last field contains `{ brief, fallback }`. Write a subject-matter brief with established facts, what the diagrams can show, and the limits of the lesson. Write the fallback as short actionable help. A beat's `hint` overrides the fallback while that beat is displayed.

Key `beats` by id. For each visible beat supply `title` and `text`, and optionally `hint`, `figure`, `narration`, `audio`, and `cues`. Plain text preserves line breaks. For `mcq`, write `choices` with `{ label, correct, feedback }` for each choice and exactly one correct answer. Wrong choices may add a declared `misconception` id. For `explore`, declare one or more `controls`:

- Range uses `{ id, label, type: "range", min, max, step, initial, unit? }`.
- Toggle uses `{ id, label, type: "toggle", initial }`. Its initial and goal values are booleans.
- Text uses `{ id, label, type: "text", initial, maxLength?, samples? }`. Select uses `{ id, label, type: "select", initial, options: [{ value, label }] }`. Use an HTML figure for either, for example a curve that reacts to a typed expression. Supply valid alternate text in `samples` so browser verification can exercise free-form controls without guessing what belongs in the input.

A beat's `figure` selects `{ id, scene, values?, highlight?, layers? }`. Use `values` for controls fixed in this beat. Student controls get defaults from their own `initial` fields. `highlight` lists named parts visible in the selected scene. Optional local `.mp3`, `.wav`, `.ogg`, or `.m4a` narration can use increasing `{ at, highlight?, scene?, layers?, anchor? }` cues, with `at` in seconds. When an anchor is supplied it must appear in the narration text. Confirm cue alignment using the actual recording.

## Figure contract

Each figure has an accessible `title`. Interactive figures can declare `layers` mapping names to part ids. A pose or cue sets a layer to false to hide it. Select one representation:

- **Image.** `{ kind: "image", title, file }` embeds a local raster image or SVG. A beat's pose uses `{ id }`. Use this for a reference figure without controls.
- **Declarative SVG.** `{ kind: "svg", title, controls, scenes, viewBox, parts }`. `controls` lists control ids, `scenes` maps scene ids to visible part ids, and `viewBox` is `[x, y, width, height]`. Parts have `id`, `type`, `tone` (`ink`, `accent`, or `muted`), and the shape fields shown in the triangle example. Supported parts are line, rect, circle, polygon, and text. A coordinate can be a number or `{ control, scale?, offset? }`. Toggles evaluate to 0/1 in bindings.
- **Independent HTML.** `{ kind: "html", title, controls, scenes, file }`. Supply a UTF-8, self-contained HTML file. The player renders it in its own sandboxed iframe. An embedding host must allow an about:srcdoc child for this figure mode. Standalone playback already permits it. Network access, form submissions, and external navigation are outside the figure contract. Include inline code and styles, and embed local visual assets. On a message from `window.parent` with `type: "lesson-figure-state"`, render from `{ scene, values, parts, layers, highlight }`. Treat these as the full current pose, including after going back or restarting. Match `scenes` to what the page actually draws. The player owns slider input and progression. See `examples/lever/lever.html`.

## Browser review

Open the exported file directly or serve it on a temporary local origin. Inspect the initial, extreme, and goal poses. Verify that a below-target control leaves Continue disabled, hitting the target enables it, and moving away disables it again. Follow one wrong choice through remediation, then a correct answer through the completion path. For skill branches, check both arms. Test keyboard controls, narrow width, and any cue-driven highlight. If the prose names a figure part, confirm that it is visible in the corresponding pose. Back and restart restore coherent state. The player remembers progress where browser storage is available.

To repair a late problem, keep the last working HTML, edit the owning beat or figure, rebuild, and repeat the affected routes. Publish the final file only after it passes. The browser checks establish behavior and layout. Check educational accuracy directly against the source material.
