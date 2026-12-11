# Activity design

## Choose the form

A short explanation can introduce a method. A checkpoint makes a judgment observable. For a project, use milestones that produce work learners can test, present, or justify. In a shared demonstration, let the operator leave evidence visible for the audience to interpret. Use 3D when viewpoint or depth reveals a relationship and playback when learners need to inspect a change over time.

| Form | Use when the learner needs to | Design and check |
| --- | --- | --- |
| Worked example | Learn how a choice leads to the next step in a method | Ask learners to predict or choose a meaningful step, reveal its effect in the worked solution, and have them use that result to explain the step or continue. |
| Source analysis | Support an interpretation or decision with evidence | Let learners select, mark, or compare evidence in the source. Keep the chosen evidence visible when they make or revise a claim. |
| Narrative or role-based scenario | Explain events as they unfold or make a decision from a particular perspective | Give learners the relevant situation and perspective. Reveal evidence when it can change their next judgment, and have learners use it to explain or revise their reasoning. Use branching when comparing possible consequences serves the learning goal. |
| Reflection and revision | Reconsider a response using an example or criteria | Keep the response alongside the example or criteria. Let learners revise a specific part and identify what improved. |
| Simulation | Change a condition and explain how the model responds | Identify the part the learner operates and the observation their action should produce. Follow the [experiment design and verification guide](simulation.md#design-the-experiment) for apparatus, trial records, and comparisons. |
| Interactive diagram | Trace a sequence, explore a structure, or follow a relationship | Use named parts and meaningful paths or layers. Give the learner a relationship to locate or explain. Check that a reveal, selection, or change of layer exposes the part the instructions name. Use the [step helper](simulation.md#reusable-interactions) when a sequence of reveals fits. |
| Code activity | Trace an algorithm, edit a rule, or test a program | Give the learner a tractable input and show the effect of a change on output or execution. Check a successful attempt and an input that exposes a likely mistake. When execution is part of the task, define the available operations and verify them offline. |
| Game or challenge | Make consequential decisions under a rule, or practice a skill through repeated attempts | Make success depend on the target strategy or skill. Show the outcome of a choice and allow the learner to revise their approach. Check that a viable strategy succeeds, a relevant poor choice has a visible consequence, and a retry behaves as intended. |
| Spatial exploration | Inspect a relationship that changes across viewpoints, sections, or orientations | Choose the views and clipping or layer controls that reveal the needed structure. Give learners a question to answer from the view. Check the relevant poses and a way to return to the initial view. Use the [orbit helper](simulation.md#reusable-interactions) when it fits. |
| Procedural practice | Perform an operation and decide what to do from its outcome | Show the consequence of each decision in the workspace. Let learners correct the relevant step, keep valid work where the task allows it, and check whether they reached the intended result. |

## Paginated layout

Show the lesson introduction once. A viewport-height grid is one way to keep navigation available. Use a compact header for the title and step, a flexible middle row for the scene, and a footer for navigation. In CSS Grid, `height: 100dvh` with `grid-template-rows: auto minmax(0, 1fr) auto` lets the middle row scroll on small screens. Place supplemental detail in a disclosure when it helps the essential controls and evidence fit together.
