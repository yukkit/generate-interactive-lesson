# LessonWorld capability reconstruction

Build the local Chinese gallery and its 20 standalone lesson/figure pairs with Node.js 24.

```sh
node scripts/public-lessons.mjs /path/to/gallery --verify
```

Pass topic IDs after the directory to build or verify a subset. The output includes an index, topic comparison, editable plan and content, each standalone figure, and each offline lesson. Comparison loads the selected official player, video, slide deck or page when requested. The local lessons and figures open without a server.

The lesson skeleton and figures are independently authored. The diagrams model the concepts at the stated level of approximation. The insertion-sort editor interprets a comparison expression in a bounded grammar. The U-Net figure illustrates network shape and conditioning without an inference engine. The sample diagrams and captions use Chinese. To include narration, attach a [local audio file](pipeline.md#narration-and-captions) in the beat's `audio` field.

## Editable examples

Each of the 20 topic directories under `examples/lessonworld/` has four files.

- `request.json` records the lesson objective, teaching material, and public reference.
- `plan.json` defines the lesson sequence, activity goals, and retry paths.
- `content.json` defines the learner-facing text, responses, and figure bindings.
- `figure.html` contains the self-contained interactive drawing.

Use the files that fit the new activity. See [p3](../examples/lessonworld/p3/) for a formula input, [p4](../examples/lessonworld/p4/) for an editable sorting rule, [p8](../examples/lessonworld/p8/) for a gesture-verified progress goal, and [p20](../examples/lessonworld/p20/) for a draggable apparatus. The [official sample index](../examples/official.html) opens the matching hosted lessons.

From the Skill directory, compile any example's two JSON files to a standalone offline lesson.

```sh
node scripts/build.mjs build examples/lessonworld/p20/plan.json examples/lessonworld/p20/content.json /tmp/telescope-lesson.html
```

Run `node scripts/benchmark.mjs examples/lessonworld/p*` to verify the complete example set. The [gallery command](#lessonworld-capability-reconstruction) produces the separate browser gallery.

## Evidence and coverage

The public index lists 20 topics. The observed inputs were the public index, 20 lesson entry documents, 20 standalone figures, 20 narration tables, and the linked paper. The site's pipeline and results sections are the public documentation about authoring and comparison. The source link inventory did not expose the complete paper task set, human judgments, or internal stage prompts. [Public gallery](https://lessonworld.fly.dev/#lessons) · [Methods and documentation](https://lessonworld.fly.dev/#how) · [Paper and appendices](https://lessonworld.fly.dev/paper.pdf)

| Scope | Evidence | Implementation |
| --- | --- | --- |
| Public lesson runtime | The published lesson pages expose figure controls, narration resources, and a figure-to-player bridge. | Independent figure/state protocol, named scene parts, gated steps, free response, narration time cues, teaching detours and replay. |
| Pinhole entry document | The published pinhole lesson embeds its figure code in the entry page. | Movable aperture, barrier toggle, ray tracing and blur comparison. |
| Lesson authoring | Paper §3 and Appendices D–E describe stage ownership, browser verification, repair, editor and critic. | The current Agent authors the plan and figures, reviews them against the source, and uses the local verifier to repair and package the result. |
| Live tutor | Paper §D.10–D.11.6 describe observations, command batching, refusals and graph edits. | [Provider-neutral agent contract](pipeline.md#platform-runtime-tutor), validated atomic turns and replay. |
| LessonBench | Paper §4 and Appendices B–C describe anonymous pairs, independent dimensions, aggregate judgments, rankings and human lesson ratings. | Local behavioral tests and independent [pairwise evaluation](#evaluate-new-candidates). |

REA's static artifacts establish shipped resources and observed bindings. The scoped analysis excludes unrelated runtime/vendor code and cannot reveal the server tutor or private generation stages. Browser tests execute the implementation separately.

## Portable authoring capabilities

The Skill takes its subject and teaching goals from the input materials. The same authoring, verification, and playback tools serve different subjects and learner levels.

| Practice | Where to use it |
| --- | --- |
| Plan from the source and review a lesson in independently editable sections | [Long-course source index and chapter review](long-course.md). |
| Select interactions that fit the concept, including manipulation, 3D views, and controllable animation | [Reusable browser components](simulation.md#reusable-interactions) or a custom HTML scene. |
| Respond to the learner's actions while preserving repeatable playback and remediation | [Structured lesson plan](authoring.md#plan), with deterministic questions, goals, and retry routes. |
| Review a storyboard after rendering, then repair the relevant source | [Browser verification and teacher editor](pipeline.md), with desktop and narrow-screen frames. |
| Ask about the current figure and guide the learner through it | [Optional host tutor bridge](pipeline.md#platform-runtime-tutor). |

OpenMAIC also demonstrates outline-driven authoring, hands-on scenes and projects, and offline playback with visual cues. Its offline project scene carries the project goals and milestones, with project completion in the hosted classroom. A self-contained project in this Skill can use activities, milestones, and evidence in one continuous HTML scene. Live collaboration and media production belong to the host platform or its authoring tools. [OpenMAIC classroom features](https://github.com/THU-MAIC/OpenMAIC#features) · [Offline export](https://open.maic.chat/docs/zh-cn/getting-started#%E5%AF%BC%E5%87%BA%E8%AF%BE%E5%A0%82)

| Topic | Interactive behavior |
| --- | --- |
| [p1 Geometric squeeze](../examples/lessonworld/p1/) | Drag angle and select the comparison area. |
| [p2 Tetrahedron](../examples/lessonworld/p2/) | Move cross section, orbit and flatten the solid. |
| [p3 Polar integral](../examples/lessonworld/p3/) | Rotate a radial strip and enter a cardioid scale expression. |
| [p4 Insertion sort](../examples/lessonworld/p4/) | Scrub each insertion and edit the comparison used to run the trace. |
| [p5 Bellman–Ford](../examples/lessonworld/p5/) | Step through passes, change the rule and add a reachable negative cycle. |
| [p6 Fluid force](../examples/lessonworld/p6/) | Move the strip sample and vary the partition and gate width. |
| [p7 Cross product](../examples/lessonworld/p7/) | Drag angle, stretch a vector and reverse product order. |
| [p8 Fuel cell](../examples/lessonworld/p8/) | Step through the reaction and cut a reactant feed. |
| [p9 Rutherford scattering](../examples/lessonworld/p9/) | Drag impact parameter, accumulate events and compare atom models. |
| [p10 Electron double slit](../examples/lessonworld/p10/) | Accumulate detections, change slit spacing and switch distributions. |
| [p11 Enzyme binding](../examples/lessonworld/p11/) | Drag substrate approach, switch shape and allow a flexible site. |
| [p12 Pendulum](../examples/lessonworld/p12/) | Drag release angle and vary string length and gravity. |
| [p13 Cylindrical capacitors](../examples/lessonworld/p13/) | Drag inner radius and change cylinder length. |
| [p14 Diffusion U-Net](../examples/lessonworld/p14/) | Scrub depth/time and toggle skip connections. |
| [p15 Line graph](../examples/lessonworld/p15/) | Build the adjacent edge graph and transfer edge features. |
| [p16 Stereochemistry](../examples/lessonworld/p16/) | Vary steric bulk and drag reaction progress. |
| [p17 Supervised optimization](../examples/lessonworld/p17/) | Drag on the loss surface and inspect the residuals of the fitted line. |
| [p18 Pinhole](../examples/lessonworld/p18/) | Drag the pinhole and adjust opening and barrier. |
| [p19 Orthographic projection](../examples/lessonworld/p19/) | Drag depth and vary rotation and perspective. |
| [p20 Galilean telescope](../examples/lessonworld/p20/) | Move the eyepiece, change focal lengths and trace oblique input. |

## Evaluate new candidates

Create a pair file such as `pair.json` with an identifier, task domain, kind (`figure` or `lesson`), source prompt or evidence, and two candidates.

```json
{
  "id":"compare-p7",
  "kind":"figure",
  "domain":"math",
  "source":{"objective":"Explain the magnitude and direction of a cross product."},
  "candidates":[
    {"id":"system-one","artifact":"one.html"},
    {"id":"system-two","artifact":"two.html"}
  ]
}
```

```sh
node scripts/pairwise.mjs review pair.json review.html
node scripts/pairwise.mjs judge pair.json /path/to/authorized-judge.mjs judgment.json
node scripts/pairwise.mjs rank judgment.json second-judgment.json
```

The human comparison page loads both local standalone candidate HTML files under anonymous labels. The exported JSON retains candidate assignment and preference. Lesson comparisons additionally collect six 1–10 ratings. An automated adapter exports `{evaluator, judge, aggregate}`; its callbacks return `{winner, confidence, explanation}`, with a stable A/B assignment across the dimension judges. Keep candidate artifacts under anonymous filenames and omit system branding from the reviewed content. The adapter loads the artifacts and decides which supplied evidence to send to an authorized evaluator. Ranking splits groups that have no comparisons between them, and counts ties as half a win per system.

This supports new evaluations. Reconstructing the paper's exact scores requires the original 250 figure tasks, model configurations and human observations.

### Compare complete lessons on fresh material

Use the three [quality tasks](../examples/quality/suite.json) for a simulation, conditional probability, and an open historical argument. Give each system the same task request. Put its offline result at `<system>/<task-id>/lesson.html`. Use short, distinct system directory names and candidate files without product branding.

```sh
node scripts/pairwise.mjs suite examples/quality/suite.json first-system second-system new-reviews
node scripts/pairwise.mjs rank ./review-results/*.json
```

Open `new-reviews/index.html` and follow each task link. Reviewers receive the source, the target activity, concept checks, and a transfer prompt. Try the lesson as a learner before entering the ratings. Aggregate the exported judgments with the ranking command. In a learning study, assess transfer with the learner's answer. In a lesson review, record how the artifact prepares a learner to answer it.
