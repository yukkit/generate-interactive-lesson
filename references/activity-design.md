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
| Game or challenge | Make consequential decisions under a rule, or practice a skill through repeated attempts | Use the [game design guide](#games-and-challenges) to connect the goal, player actions, feedback, and success to the skill learners should practice. |
| Spatial exploration | Inspect a relationship that changes across viewpoints, sections, or orientations | Choose the views and clipping or layer controls that reveal the needed structure. Give learners a question to answer from the view. Check the relevant poses and a way to return to the initial view. Use the [orbit helper](simulation.md#reusable-interactions) when it fits. |
| Procedural practice | Perform an operation and decide what to do from its outcome | Show the consequence of each decision in the workspace. Let learners correct the relevant step, keep valid work where the task allows it, and check whether they reached the intended result. |

## Games and challenges

Use the teacher's theme when supplied. Otherwise choose a concise theme grounded in what players need to learn and do. Prefer a believable scene where players have a recognizable role, work with objects or information that belong there, and see the situation change through play. Use convincing proportions, materials, lighting, and equipment details where they help players recognize the setting or act in it. Introduce the situation briefly and let the scene carry it. A simple challenge fits when it serves the activity better.

Give players a concrete goal they can recognize in the game. Build a repeatable loop of making a meaningful move, seeing or measuring its consequence, and deciding how to retry or advance. Show success in the scene or its working state. Add animation or sound when it makes the situation, action, or result easier to recognize or more satisfying.

### Layout for the players

Choose the layout from who can act at the same time and what they share.

- **Single player.** Give one main play area visual priority. Keep the goal, controls, and feedback near the action.
- **Independent players on one screen.** Give each player an equally usable play area with local controls, feedback, and progress. A side-by-side split suits two players when both areas are legible and the device can handle their inputs. Keep shared scores or round information together.
- **Shared or turn-based play.** Use one board for shared play state. Show who can act, what each person or team controls, and how the shared state changes. Use turns or teams when they fit the task and make the available space or input usable for the group.

### Stage progression

When the game has stages, introduce the core action as needed, then change the problem or constraint so players apply it in a new way. Show the current goal and make the condition for advancing clear. Leave enough time to inspect the result or use feedback to retry.

For independent play, let each player advance when they meet their own condition. Use shared transitions when a common turn, result, or discussion calls for one. In competition, show each player's progress and scoring. Base success on the target skill. When comparing scores or times, give players comparably demanding tasks and similar opportunities to act.

### Verify the game

Play a viable strategy, try a plausible mistake, and use the feedback to retry. Check that advancing demonstrates the intended skill. When the goal is to build or reason, use the resulting construction, prediction, or explanation as evidence. At the intended size and input method, test the promised play arrangement. When players act simultaneously, exercise concurrent inputs. For independent play, advance one player while another is still acting. For shared turns, verify who can act and which state carries forward.

## Paginated layout

Show the lesson introduction once. A viewport-height grid is one way to keep navigation available. Use a compact header for the title and step, a flexible middle row for the scene, and a footer for navigation. In CSS Grid, `height: 100dvh` with `grid-template-rows: auto minmax(0, 1fr) auto` lets the middle row scroll on small screens. Place supplemental detail in a disclosure when it helps the essential controls and evidence fit together.
