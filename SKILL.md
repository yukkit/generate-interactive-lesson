---
name: generate-interactive-lesson
description: Create or revise a self-contained interactive HTML lesson from a teaching goal, problem, figure, handout, or textbook.
---

# Generate interactive lessons

## Work with the teacher

Review the brief and supplied materials before asking for a design decision. For a new lesson or open-ended revision, co-design by default. Ask one unresolved teaching decision at a time when it would change the lesson. Prioritize who acts and what learners do or observe. When the teacher requests direct delivery, decide the remaining details and build. Handle targeted edits and checks directly.

Use the requested teaching language, defaulting to the language of the teacher's request. Apply it throughout the lesson, including figure labels and feedback.

## Plan the teaching content

Identify learners' starting point and what they should be able to explain or do in the available time. Decide who operates the lesson and how the audience follows. Use the teacher's brief and source to set the level and terminology. Check relevant passages, figures, tables, equations, and labels. Retain originals where learners need to inspect them. Render scanned pages or use OCR where useful, and flag essential details you cannot verify.

Use [subject design](references/subject-design.md) when the discipline changes what counts as evidence. When a curriculum or assessment is specified, [confirm its requirements](references/curriculum-design.md) before choosing activities. Use the [long-course workflow](references/long-course.md) when coverage requires a source index or chapter outline.

Decide what response or work would demonstrate the goal. This can happen in class discussion. For each core activity, identify the learner's action, the evidence it reveals, and the judgment or revision that evidence supports. Use the [activity design guide](references/activity-design.md) to choose the form and sequence, then choose a representation. Give connected views distinct roles and keep them in sync.

Use a locally verifiable rule for scored checkpoints, such as a set of accepted answers, a numerical tolerance, or a known model state. Give open tasks criteria or an example for self-review. For measurable results, derive expected values from the source or model before testing.

## Design the layout and visual style

Keep the prompt, place to act, and resulting evidence together. Use one short prompt that names the target and the action. A question title can serve as the prompt. Place follow-up questions beside the evidence they use. Keep criteria visible and put teacher notes in a disclosure when useful. Tie feedback to the learner's actual choice or state and point to evidence they can use to explain or retry. If continuation is gated, show the requirement and its completion beside the control. Leave time to inspect the result.

When the task calls for changing or inspecting something on a figure, let learners act on a recognizable object, region, or handle and see the response there. Put the action cue near the target. Use a separate control when it better serves parameter adjustment, precision, or access. Provide a keyboard-operable way to complete any essential pointer action and reach the same evidence. Keep focus visible and cues available on touch.

Follow the requested style, devices, and classroom setting. Give the current task, primary action, and evidence visual priority. Use panels or badges where they clarify grouping or learner state. Default to desktop and iPad, with phones secondary. Favor familiar controls, readable text and labels, and state cues that include text or shape alongside color. Keep the label, appearance, and relative placement of recurring controls consistent across scenes when they perform the same action. Aim for 44 × 44 CSS pixels for standalone touch controls, leave space between targets, and reflow content at narrow widths. For projection, prioritize the main visual and labels students must read from a distance.

Use one active scene at a time when learners need guided progression. Break at meaningful changes in the task and keep work that depends on the same evidence together. For one-screen scenes, fit the prompt, material, controls, evidence, and continuation together on the intended desktop and tablet sizes. Keep navigation available when the scene scrolls. On a scene change, start at its top, keep inactive scenes outside the layout and keyboard order, and carry forward learner work. See the [paginated layout example](references/activity-design.md#paginated-layout) when implementing this structure.

## Build

Author HTML, CSS, and JavaScript directly. Bundle the lesson's code, media, and browser dependencies in one HTML file that opens offline. Use the [reusable interaction helpers](references/simulation.md#reusable-interactions) where they fit.

## Review and verify

Check the source against the teaching material and plan. Review the model, expected values, state transitions, feedback, and bundled dependencies where relevant. Then open the actual export offline and complete the main learner path with the cues provided on first entry. Check that the lesson gives learners the evidence they need to produce the response or work planned for the goal.

- **Actions and evidence.** Start each core activity using its entry cues. Operate the actual target and check that the result supports the next task. If a later scene uses this result, verify that it receives the learner’s actual result. For gestures, check the response during and after the action. Exercise the intended mouse, touch, and keyboard paths, including any keyboard alternative. Where discussion happens off-screen, check that the operator can pause and continue at the planned pace.
- **Layout and navigation.** Inspect viewport screenshots at normal zoom on entry and after the key action. Use the intended sizes, with 1280 × 720 as the default desktop size and a touch-enabled iPad viewport for the default tablet check. Check a phone width when in scope. For one-screen scenes, the prompt, essential controls, evidence, and continuation must fit together without scrolling. Trim duplicate instructions visible in the screenshots. Advance and return to check that focus moves to the active scene, the scene starts at its top, and learner work is retained.
- **Feedback and retry.** Try a plausible wrong answer or unmet condition and a successful attempt. Check that feedback gives the learner a next action, that remediation returns to the checkpoint when provided, and that success enables continuation.
- **Simulations.** Follow the [simulation verification guide](references/simulation.md#verify-the-export) to check readings, trial records, and reset behavior.

Fix findings and repeat the affected checks. Recheck the main path when shared behavior or navigation changes. Deliver the HTML and state material assumptions or verification limits, including when touch was emulated.
