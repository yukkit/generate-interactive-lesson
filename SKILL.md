---
name: generate-interactive-lesson
description: Turn a teaching goal, problem, textbook page, handout, figure, or longer teaching material into a self-contained web lesson. Choose direct manipulation, worked examples, source analysis, or reflection based on what learners need to do.
---

# Generate interactive lessons

## Plan the teaching content

Read the material and identify what the learner needs to notice, do, or explain. Take the subject, audience, and terminology from the materials and the teacher's brief. Choose the activities, sequence, pacing, and feedback that serve that outcome.

Let learners act on the subject itself when useful. Make the apparatus, model, or representation visibly respond to their input. Give them a reason to try an action and a way to tell what changed. A game can tie success to the target skill. A project can let learners build or revise an artifact across meaningful milestones.

Choose graphics and controls to express the concept. Use the [simulation helpers and components](references/simulation.md) when their behavior fits what the learner needs to do. Build a custom scene or interaction directly when the material calls for it.

When a concept needs several views, use each visual to answer a different question. Keep representations aligned as learners change the same quantity. For measurable results, work out a few source-backed expectations first and check the numbers the exported lesson actually shows.

An explanation can stand on its own. A procedure might benefit from a worked example, an interpretation from comparing sources, and a relationship from changing a condition and observing the result.

Use a locally verifiable correctness rule for scored checkpoints. Multiple-choice questions, numerical answers with a defined tolerance, and short answers with listed equivalents all qualify. Plan how a correct answer advances the lesson, what feedback a wrong answer gets, and how the learner returns to retry after any detour. An operation can gate progress on a known state or calculated result. Use evidence-based criteria or examples for self-review in open interpretations.

Inspect the source figures, equations, tables, and labels where they carry meaning. Keep source images when the learner needs to read the original. Render pages or use OCR when a scanned PDF lacks readable text. If essential notation or evidence is still unreadable, identify the affected part before relying on it.

Use the [long-course workflow](references/long-course.md) when a source index, coverage outline, or independently reviewable chapters would help. A lesson with a continuous experiment, investigation, or branching sequence can keep that experience together in one HTML lesson or plan.

## Design the layout and visual style

Once the learning flow is clear and before writing the HTML, decide what students should notice first and how the main activity, instructions, evidence, and feedback should sit together. Choose the visual treatment from the material, the learners, and the viewing conditions, such as a projector or a phone. Follow the teacher's requested style when given.

The Agent makes this decision as part of planning. A short lesson may need only a layout idea and a visual direction. Across several scenes, keep cues consistent where they help students follow the lesson and adapt each layout to its activity.

## Work with the teacher

For a new lesson or open-ended revision, co-design by default. Offer one short teaching decision at a time and wait for the teacher's response. Ask about layout or style only when the choice materially affects how the lesson will be used. If the teacher asks for direct delivery, decide remaining details and build. Handle targeted edits and checks directly.

Use the requested teaching language, defaulting to the language of the teacher's request. Apply it to the lesson, including interactive feedback and any labels in the figures.

## Build

Author the lesson in the current Agent session. Use self-contained HTML, CSS, and JavaScript when the design calls for a custom page layout or an interaction that spans the lesson. For lessons that benefit from the shared player and its progression, feedback, or editing tools, use the [structured authoring contract](references/authoring.md). It supports custom HTML figures within the player. For revisions to a structured package, use the [browser editor](references/pipeline.md#edit-a-lesson-in-the-browser).

Package the code, media, and any chosen browser libraries in one HTML file that runs offline.

## Review and verify

Review the authored source first. Check factual content against the teaching material and check the code against the teaching and visual plan. Trace the learner's actions, state changes, and feedback. Check model logic, branch and reset behavior, and bundled dependencies where relevant. For a structured lesson, include the plan, content, and custom figure code.

Once the source review passes, open the actual export offline in a browser. Try the learner's main path, including the key action or response, its feedback, and the ending. Check that the main activity and evidence remain easy to find and read at the intended viewing size. Check a narrow viewport and keyboard alternatives where relevant.

When a checkpoint controls progression, try a wrong answer or unmet goal and a successful attempt. Verify that any remediation route returns learners to the checkpoint and that a successful attempt reaches the intended next step.

For a simulation, [capture and inspect intermediate poses and assert visible readings](references/simulation.md#verify-the-export) whenever they convey the concept. Include the same checkpoints on a narrow viewport. Derive expected readings from the model or source and check the numbers the learner sees.

When either check finds a problem, return to the relevant planning, design, or implementation step and revise the affected part. Review the changed source, rebuild, and repeat the affected browser checks. Recheck the main learner path when a change affects shared behavior or navigation. Deliver the final file after the checks pass. State any design assumptions or verification limits that materially affect the result.
