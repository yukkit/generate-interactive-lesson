---
name: generate-interactive-lesson
description: Turn a teaching goal, problem, textbook page, handout, figure, or longer teaching material into a self-contained interactive web lesson.
---

# Generate interactive lessons

## Plan the teaching content

Read the material and identify what the learner needs to notice, do, or explain. Take the subject, audience, and terminology from the materials and the teacher's brief. Use the relevant section of the [subject design guide](references/subject-design.md) when the discipline affects the task or what counts as evidence.

When the request or materials specify a curriculum or assessment, use the relevant section of the [curriculum alignment guide](references/curriculum-design.md). Reuse the subject teaching and interaction design, and apply the requirements that change the lesson's scope, level, terminology, or assessment. Use the region as context and identify the programme from the brief or materials.

Before dividing the lesson into screens, identify who will operate it and how the audience will follow it. Give learners a purpose in each core activity. Decide what they need to observe, do, or explain, what action on the material will bring the evidence into view, and how that evidence supports their next judgment, explanation, or revision. When steps belong to one task, carry forward the observations, decisions, or work needed later. Use the [activity design guide](references/activity-design.md) to choose the sequence, activity form, pacing, and feedback.

Choose the representation after defining the action. When learning depends on manipulation, make the relevant object or representation the primary control. Keep the relevant evidence visible and show the effect of the action there. Use 3D when changing viewpoints or seeing depth reveals a relationship learners need to understand. Use animation or playback when learners need to follow a change or inspect a sequence.

When a concept needs several views, use each visual to answer a different question. Keep representations aligned as learners change the same quantity. For measurable results, work out a few source-backed expectations first and check the numbers the exported lesson actually shows.

Use a locally verifiable correctness rule for scored checkpoints. Multiple-choice questions, numerical answers with a defined tolerance, and short answers with listed equivalents all qualify. Plan how a correct answer advances the lesson, what feedback a wrong answer gets, and how the learner returns to retry after any detour. An operation can gate progress on a known state or calculated result. Use evidence-based criteria or examples for self-review in open interpretations.

Inspect the source figures, equations, tables, and labels where they carry meaning. Keep source images when the learner needs to read the original. Render pages or use OCR when a scanned PDF lacks readable text. If essential notation or evidence is still unreadable, identify the affected part before relying on it.

Use the [long-course workflow](references/long-course.md) when a source index, coverage outline, or independently reviewable chapters would help. A lesson with a continuous experiment, investigation, or branching sequence can keep that experience together in one HTML lesson or plan.

## Design the layout and visual style

Once the learning flow is clear and before writing the HTML, decide what students should notice first and where the operator should act. Build the layout around the source, model, or draft students work with. Place instructions, controls, and feedback near the evidence they refer to. Use panels or badges when they clarify a grouping or show a state the learner needs. For projection, prioritize the main visual and legible labels at classroom viewing distance. Choose the visual treatment from the material, the learners, and the viewing conditions. Follow the teacher's requested style when given.

Prioritize PC and iPad layouts by default, with phone layout as a secondary target. Plan desktop mouse and keyboard use and iPad touch use in the expected orientation. Give touch users access to the same evidence and feedback through taps or drags. Follow the devices specified in the teaching brief.

For a short sequence of distinct activities, default to one active scene per desktop screen. Show the course introduction once and leave compact navigation on later scenes. Plan the active title, primary controls, evidence, and continuation to fit the intended viewport together. Mark each such beat with `oneScreen: true` when using the structured player. Split a dense activity into meaningful steps or put supplementary detail behind a disclosure. Use a scrolling layout when the activity requires extended continuous reading or when the teacher requests it.

## Write classroom prompts and feedback

Give the current task one clear prompt. Use a question as the scene title when it can do that job. Add instructions for details that affect the response, such as the part to inspect, the control to use, or the form of the answer. Put teacher pacing and facilitation notes in a teacher view or disclosure when students have no immediate use for them. Keep any criteria students need for the current task in view.

Write prompts the teacher could read aloud. Name the object and say what to look for, do, or explain. When the learner's action supplies evidence for a follow-up question, show the question with that result. Tie feedback to the actual selection, answer, or state and point to what the learner can check next. For example, "You picked the highest point on the position graph. Compare how steep the line is at each marked point." If the response could come from several misconceptions, give an evidence check the learner can use to retry.

## Work with the teacher

For a new lesson or open-ended revision, co-design by default. Offer one short teaching decision at a time and wait for the teacher's response. Prioritize decisions about who acts or what learners will do or observe when the choice materially affects the activity. Ask about layout or style only when it affects how the lesson will be used. If the teacher asks for direct delivery, decide remaining details and build. Handle targeted edits and checks directly.

Use the requested teaching language, defaulting to the language of the teacher's request. Apply it to the lesson, including interactive feedback and any labels in the figures.

## Build

Author the lesson in the current Agent session. Use self-contained HTML, CSS, and JavaScript when the design calls for a custom layout or a workspace that shares learner state across steps. Use the [structured authoring contract](references/authoring.md) when the player and its progression, feedback, and editing tools fit. A custom HTML activity can also run within a single beat. For revisions to a structured package, use the [browser editor](references/pipeline.md#edit-a-lesson-in-the-browser).

Package the code, media, and any chosen browser libraries in one HTML file that runs offline.

## Review and verify

Review the authored source first. Check factual content against the teaching material and check the code against the teaching and visual plan. Trace the learner's actions, state changes, and feedback. Check model logic, branch and reset behavior, and bundled dependencies where relevant. For a structured lesson, include the plan, content, and custom figure code.

Once the source review passes, open the actual export offline in a browser. Run the main path as the intended operator, including the key action, its result, and the ending. When responses happen orally or off-screen, confirm that the operator can continue at the planned pace. For the default device targets, verify the PC path and the iPad path in the intended orientation with touch input. Check that the operator can see the main activity, evidence, and continuation together in scenes designed for one screen. Exercise keyboard alternatives where relevant. Check the main path at a phone width when phones are in scope.

For each core activity, perform the action, inspect the result where it appears, and check that it supports the intended explanation, judgment, or next step. Where observations or work carry forward, check that the next step receives the actual result.

Review the screen on entry and after the first meaningful action. Read the title and prompt together, then remove any line whose removal leaves the task, evidence, instructions, and feedback equally clear. Check that the main evidence draws attention before navigation and ancillary notes. For a plausible wrong attempt, check that the feedback matches the attempt and points to evidence the learner can inspect.

For one-screen scenes, check an actual viewport screenshot at normal zoom using the intended desktop size or 1280 × 720 when no size is given. Check that navigation, the primary controls, and their evidence are fully in view together on entry and after the key action, including any newly available submit or continue button. Check without scrolling to each element. If they do not fit, reduce surrounding chrome, reflow the layout, or split the scene while keeping controls and text readable.

When a checkpoint controls progression, try a wrong answer or unmet goal and a successful attempt. Verify that any remediation route returns learners to the checkpoint and that a successful attempt reaches the intended next step.

For a simulation, [verify the apparatus and evidence at meaningful moments](references/simulation.md#verify-the-export). Check what the learner sees before acting, during the action, and after finishing or resetting. For an experimental time series, check the recorded trace itself as well as the current reading.

For direct manipulation, use the primary control in the exported page and check its response during and after the action. Exercise the relevant input methods.

When either check finds a problem, return to the relevant planning, design, or implementation step and revise the affected part. Review the changed source, rebuild, and repeat the affected browser checks. Recheck the main learner path when a change affects shared behavior or navigation. Deliver the final file after the checks pass. State any design assumptions or verification limits that materially affect the result.
