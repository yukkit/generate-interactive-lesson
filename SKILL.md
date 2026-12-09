---
name: generate-interactive-lesson
description: Generate, revise, or validate a playable interactive HTML lesson from a teaching goal, textbook page, handout, or figure. Use for lessons where learner actions unlock steps and answer choices lead to feedback, remediation, or mastery branches.
---

# Generate interactive lessons

Deliver a self-contained HTML lesson that students can open in a browser. Use the bundled LessonEngine for course flow and rendering. Read [the authoring contract](references/authoring.md) for file formats, figure options, and commands. The examples show a declarative geometry figure and a separate authored simulation.

1. **Ground and plan.** Inspect the supplied material, including the rendered source figure when relevant. Identify the audience, objectives, and facts the lesson should preserve. Write `plan.json` with acts, typed beats, transitions, operation goals, and wrong-answer paths back to the original question. Validate the plan before adding prose.
2. **Build the figure and write the acts.** Use a declarative figure for standard diagrams. For source-specific behavior, write a self-contained figure and declare its controls, scenes, and named parts. Inspect the figure at the initial value, goal value, and range limits. Fill `content.json` act by act from the accepted plan and figure vocabulary. Independent act writers can work in parallel when the host permits delegation. Write feedback that addresses the actual wrong choice and a remediation beat that explains the idea another way. Add a tutor brief and an offline help message. Use local narration when supplied or explicitly requested and available.
3. **Assemble and repair.** Run the build. An error names the beat or figure to fix. Fix the owning act or figure, then rebuild. Keep node ids, goals, and transitions stable during content edits. If the plan itself is wrong, correct it and revalidate it before reassembling.
4. **Edit and review the rendered lesson.** Read the lesson in learning order for continuity and consistent terminology. Open the built HTML in a browser, keeping review candidates separate from any previously accepted export. Walk the below-target, target-met, correct, and incorrect-to-remediation-to-retry routes. Check each figure scene, control extremes, narration cues when present, and narrow-screen layout. Compare what the figure shows with the prose and the original material. Rebuild and repeat the affected checks after repairs. Report any browser checks the environment could not run.
5. **Deliver.** Link the final HTML. When editable sources are requested, also include the plan, content, and referenced assets together. In a workspace with a delivery manifest, register the validated artifacts through that workspace's established mechanism.

Example request: “用这张教材插图做一节初中物理互动课。学生先移动砝码找平衡，判断错了就先补讲再回原题。”
