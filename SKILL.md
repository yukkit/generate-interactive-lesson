---
name: generate-interactive-lesson
description: Plan, create, or revise a self-contained interactive HTML lesson, including diagrams, simulations, and educational games, from a teaching goal, source material, or existing lesson.
---

# Generate interactive lessons

## Work with the teacher

Start from the teacher's request and available materials. A short teaching goal or a clearly scoped source can be enough to begin. Choose the collaboration style from the request and handle targeted edits and checks directly.

- **Plan together.** When the teacher wants help deciding what to make, guide one consequential teaching decision at a time. Offer a few feasible activities when a choice helps, and explain what students would do, observe, or learn in each. Use the agreed choices when a lesson is requested.
- **Deliver a lesson.** When the teacher asks for a finished lesson or delegates the design, use the brief and materials to infer the level and choose the activity, interaction, pacing, and success criteria. Ask a focused question only when the goal or an essential constraint cannot reasonably be inferred. Build and verify the lesson in the current turn, and state material assumptions at delivery.

Use the requested teaching language, defaulting to the language of the teacher's request. Apply it throughout the lesson, including figure labels and feedback.

## Revise an existing lesson

Use the supplied lesson as the baseline. Trace the affected content, controls, and learner state, and reproduce a reported problem in the browser when possible. Keep the existing teaching content, visual conventions, and working interactions wherever they still fit. Revisit planning and design decisions affected by the request.

Edit the maintained source and use its export workflow when available. Edit standalone HTML directly when that is the source.

## Plan the teaching content

Identify learners' starting point and what they should be able to explain or do in the available time. Decide who operates the lesson and how the audience follows. Use the teacher's brief and source to set the level and terminology. Check relevant passages, figures, tables, equations, and labels. Retain originals where learners need to inspect them. Render scanned pages or use OCR where useful, and flag essential details you cannot verify.

Use [subject design](references/subject-design.md) when the discipline changes what counts as evidence. When a curriculum or assessment is specified, [confirm its requirements](references/curriculum-design.md) before choosing activities. Use the [long-course workflow](references/long-course.md) when coverage requires a source index or chapter outline.

Decide what response or work would demonstrate the goal. This can happen in class discussion. For each core activity, identify the learner's action, the evidence it reveals, and the judgment or revision that evidence supports. Use the [activity design guide](references/activity-design.md) to shape the form and sequence. Apply the guidance for the chosen activity, including [games and challenges](references/activity-design.md#games-and-challenges) when the teacher requests a game.

Use a locally verifiable rule for scored checkpoints, such as a set of accepted answers, a numerical tolerance, or a known model state. Give open tasks criteria or an example for self-review. For measurable results, derive expected values from the source or model before testing.

## Design the interaction

Choose the representation that best shows what learners need to observe. Give real objects and settings a convincing appearance, with recognizable forms, proportions, and relevant details. Ground meaningful shapes, positions, and motion in the supplied material, known features, or the model's rules. Consult a credible reference when a detail that matters to the activity is uncertain. Where appearance remains uncertain, create a plausible depiction suited to the context and explain inferences that affect interpretation. Use a cutaway, schematic, or overlay when it makes an important feature easier to see. Keep labels near their features and visual cues consistent across views and states. Give connected views distinct roles and keep them in sync.

When learners can naturally act on what a figure depicts, make the figure the primary interaction. Start mouse and touch actions on the depicted object, region, view, or attached handle. Put the cue near the target and show the response in the figure. Provide a keyboard path to the same evidence with visible focus, and keep cues available on touch.

Use a separate primary control for actions without a natural target in the figure, such as playback, precise numeric entry, or selecting an independent preset. Separate controls can also give an accessible alternative. Use a slider when exploring a range yields useful intermediate observations. Use a timeline scrubber for inspecting intermediate moments in playback. For distinct stages, use labeled steps and show the active stage. Use named choices to switch among conditions.

## Design the layout and visual style

Keep the prompt, place to act, and resulting evidence together. Use one short prompt that names the target and the action. A question title can serve as the prompt. Place follow-up questions beside the evidence they use. Keep criteria visible and put teacher notes in a disclosure when useful. Tie feedback to the learner's actual choice or state and point to evidence they can use to explain or retry. If continuation is gated, show the requirement and its completion beside the control. Leave time to inspect the result.

Follow the requested style, devices, and classroom setting. Give the current task, primary action, and evidence visual priority. Use panels or badges where they clarify grouping or learner state. Default to desktop and iPad, with phones secondary. Favor familiar controls, readable text and labels, and state cues that include text or shape alongside color. Keep the label, appearance, and relative placement of recurring controls consistent across scenes when they perform the same action. Aim for 44 × 44 CSS pixels for standalone touch controls, leave space between targets, and reflow content at narrow widths. For projection, prioritize the main visual and labels students must read from a distance.

Use one active scene per independent learning path when learners need guided progression. Break at meaningful changes in the task and keep work that depends on the same evidence together. For one-screen scenes, fit the prompt, material, controls, evidence, and continuation together on the intended desktop and tablet sizes. Keep navigation available when the scene scrolls. On a scene change, start at its top, keep inactive scenes outside the layout and keyboard order, and carry forward learner work. See the [paginated layout example](references/activity-design.md#paginated-layout) when implementing this structure.

## Build

For new lessons, author HTML, CSS, and JavaScript directly. Bundle the lesson's code, media, and browser dependencies in one HTML file that opens offline. Use the [reusable interaction helpers](references/simulation.md#reusable-interactions) where they fit.

## Review and verify

Review the source against the teaching material and plan. Check the model, expected values, state transitions, feedback, and bundled dependencies where relevant.

Open the actual HTML offline. For new lessons, complete the main learner path using the entry cues. For revisions, exercise the changed path from its usual entry through its result and continuation, including any connected scenes, feedback, or state it affects. Verify that learners get the evidence they need for the planned task.

- **Actions and evidence.** For direct manipulation, start on the depicted target or its attached handle with the intended mouse or touch input and verify that it yields the required observation or record. Check the response during and after the action, including intermediate values or times for sliders and scrubbers. Exercise the keyboard path separately. If later scenes use the result, verify that they receive the learner's actual result. Where discussion happens off-screen, check that the operator can pause and continue at the planned pace.
- **Core figures.** Inspect each core figure on its own at normal size, with its labels and legend. Check that learners can read the relevant relationships and distinguish meaningful states or changes. Check important forms, proportions, motion, and effects against the available evidence or model, and confirm that inferred details fit the context. Use a common viewpoint and scale when they affect a comparison, and make deliberate differences clear.
- **Layout and navigation.** Inspect viewport screenshots at normal zoom on entry and after the key action. Use the intended sizes, with 1280 × 720 as the default desktop size and a touch-enabled iPad viewport for the default tablet check. Check a phone width when in scope. For one-screen scenes, the prompt, essential controls, evidence, and continuation must fit together without scrolling. Trim duplicate instructions visible in the screenshots. In multi-scene lessons, exercise the available transitions. Check the affected scene's starting position and keyboard focus. Where learners can return, verify that their work is retained.
- **Feedback and retry.** Where the lesson checks an answer or condition, try an unsuccessful attempt and a successful one. Check that feedback gives the learner a next action, that any remediation returns to the checkpoint, and that success enables any gated continuation.
- **Simulations.** Follow the [simulation verification guide](references/simulation.md#verify-the-export) to check readings, trial records, and reset behavior.

Fix findings and repeat the affected checks. Recheck the main path when shared behavior or navigation changes. Deliver the HTML and state material assumptions or verification limits, including when touch was emulated.
