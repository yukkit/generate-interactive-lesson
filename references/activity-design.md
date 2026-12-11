# Activity design

Choose the form after identifying what the learner needs to do. Match the action to the work of the subject. A learner might mark evidence directly on a source, test a parameter on a model, or revise a sentence in a draft. Keep the result in that workspace so the learner can inspect it and decide what to do next. Use a role or scenario when it gives that decision a meaningful purpose or constraint.

## Choose the form

A brief explanation can introduce a concept or demonstrate a method. A checkpoint collects evidence of a specific judgment or skill. For a project, define a meaningful result and checkable milestones. Each milestone should advance the learner's work toward a result they can test, present, or justify.

Pick the form that fits what learners need to do or observe. In a shared demonstration, the operator can carry out the action and leave the evidence visible for the audience to interpret. The same lesson can use different forms or keep a shared activity across steps when continuity matters.

| Form | Use when the learner needs to | Design and check |
| --- | --- | --- |
| Worked example | Learn how a choice leads to the next step in a method | Ask learners to predict or choose a meaningful step, reveal its effect in the worked solution, and have them use that result to explain the step or continue. |
| Source analysis | Support an interpretation or decision with evidence | Let learners select, mark, or compare evidence in the source. Keep the chosen evidence visible when they make or revise a claim. |
| Reflection and revision | Reconsider a response using an example or criteria | Keep the response alongside the example or criteria. Let learners revise a specific part and identify what improved. |
| Simulation | Change a condition and explain how the model responds | Identify the controls and the observation that answers the question. Follow the [experiment design and verification guide](simulation.md#design-the-experiment) for apparatus, trial records, and comparisons. |
| Interactive diagram | Trace a sequence, explore a structure, or follow a relationship | Use named parts and meaningful paths or layers. Give the learner a relationship to locate or explain. Check that a reveal, selection, or change of layer exposes the part the instructions name. Reuse the [step helper](simulation.md#reusable-interactions) or [figure layers](authoring.md#figure-contract) where they fit. |
| Code activity | Trace an algorithm, edit a rule, or test a program | Give the learner a tractable input and show the effect of a change on output or execution. Check a successful attempt and an input that exposes a likely mistake. For bounded formulas, use the [existing expression support](authoring.md#plan). When execution is part of the task, verify it offline for the language and operations the lesson offers. |
| Game or challenge | Make consequential decisions under a rule, or practice a skill through repeated attempts | Make success depend on the target strategy or skill. Show the outcome of a choice and allow the learner to revise their approach. Check that a viable strategy succeeds, a relevant poor choice has a visible consequence, and a retry behaves as intended. |
| Spatial exploration | Inspect a relationship that changes across viewpoints, sections, or orientations | Choose the views and clipping or layer controls that reveal the needed structure. Give learners a question to answer from the view. Check the relevant poses and a way to return to the initial view. Use the [orbit helper](simulation.md#reusable-interactions) when it fits. |
| Procedural practice | Perform an operation and decide what to do from its outcome | Follow the [procedural practice guide](authoring.md#practice-a-procedure) to plan visible consequences, local correction, and a checkable completion condition. |

## Build and verify the activity

Use the existing [structured player](authoring.md) for progression, checkpoints, feedback, and figure cues where they fit. Use a custom offline scene when the activity depends on a shared model, a continuous run, or a specialized workspace. Combine the needed components under the same interaction state. Keep the learner's action and evidence visible together at the intended viewing size.

Check the exported activity with its real input and output. Where learners can take a different action, check a relevant alternative against the task's rules or evidence. Check the retry, reset, or continuation where provided. When the task expects an interpretation or an original artifact, provide criteria or an example for learner review and check that sufficient evidence is available to use them.
