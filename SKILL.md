---
name: generate-interactive-lesson
description: Generate, revise, or validate a playable interactive HTML lesson from a teaching goal, textbook page, handout, or figure. Use when learners interact with the material and their actions affect the lesson.
---

# Generate interactive lessons

Create a self-contained HTML lesson with the bundled LessonEngine. Choose the learner experience from the material, the audience, and the learning goal. Decide what the learner can do, what changes as a result, and how that helps them learn. Use the [authoring contract](references/authoring.md) for the engine's capabilities and build commands. Its examples illustrate how to express a design in the engine.

## Choose how to work with the user

- **Co-design by default.** For a new lesson or an open-ended revision, inspect the material and build on the teacher's decisions. Ask the teacher to confirm or revise one short recommendation per turn. Once the choices that matter are settled, build and deliver.
- **Direct delivery on request.** If the user asks for the finished lesson directly or to skip check-ins, make the remaining design decisions and deliver. Disclose assumptions that materially affect the result.
- **Targeted revisions and validation.** Make specific requested edits or run the requested checks directly.

## Language

Use the teacher's language for the conversation. Write the lesson in the requested teaching language, defaulting to the language of the teacher's request. Set the locale in `plan.json` and apply it across the lesson, including figures and help. Supply localized player labels if the locale has none bundled.

## Build and deliver

1. Read the source and inspect its figures when they matter. Define the learner's experience in `plan.json` and validate it.
2. Write `content.json` and the figures and media the design needs. Keep the content grounded in the source and aligned with the plan.
3. Build the HTML, run the browser verifier, and try the lesson as a learner. Use the [browser review procedure](references/authoring.md#browser-review) to check the interactions, paths, and narrow-screen layout. Repair any issues before linking the HTML. Include editable sources when requested.

For authorized model orchestration or a platform tutor, see [pipeline and platform integration](references/pipeline.md).
