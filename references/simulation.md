# Custom simulations

## Design the experiment

Plan one representative learner action before implementing the scene. Identify what the learner operates, the motion or change they can see, the instrument or observation that gives them evidence, and how these will appear together. Plan what is visible at setup, while the action is underway, and when the learner compares results. A brief sketch or a few lines in the lesson plan suffice.

For a physical experiment, take the arrangement of the apparatus from the source or a credible lab setup. Show the working parts whose position, motion, or connection explains the result and make the manipulable part recognizable in the scene. Put relevant scales or readings at the instrument or beside the working area. Use a cutaway, schematic, or spatial view when it makes the mechanism easier to inspect. For a model of an abstract idea, use the representation that makes the relationship visible.

### Compare conditions with presets

Offer a few named presets when repeatable comparisons serve the learning goal. Start from the question the learner will answer with the evidence. For a single-variable investigation, vary the quantity under study and keep other relevant conditions fixed. Use the same observable, units, and scale when learners compare results, unless changing the scale is itself part of the task. Name the setups by their conditions so learners can still make their own prediction.

Apply each preset through the same model and controls used for manual settings. For a timed experiment, stop the current run and load a fresh initial pose and recording for the selected setup. Keep any deliberately saved comparison run visible with its own label and settings. Ask the learner to make the comparison after gathering the results. For a continuously updated model, the selected setup can redraw the current theoretical view immediately.

### Record measurements and show predictions

Decide what each graph represents and label it accordingly. A plot of a model's theoretical response can show the whole curve when it serves the activity. In a predict–test sequence, reveal an answer-bearing curve after the learner has tested their prediction or explicitly opens the explanation.

A graph that represents measurements from the current trial starts with the initial sample or an empty trace. Extend it as the physical state advances. With direct manipulation, record only the path the learner traverses. A control that jumps within a trial may record the destination as a point, with unvisited intervals left blank. On reset or a parameter change, start a fresh record or keep explicitly labeled earlier trials for comparison. Keep the apparatus pose, instrument reading, graph cursor, and recorded samples tied to the same model state.

When learners manipulate a live experiment, use the simulated motion and time for quantities that depend on rate or direction. When a control scrubs a precomputed pass at a fixed speed, identify it as a trial preview and label the displayed value as the reading at that moment. In a replay, the complete recorded trace can be visible and the cursor indicates the current moment.

For example, in an induction experiment, show a movable coil, the magnetic region it crosses, and the voltage reading together. With the coil still short of the field boundary, the reading is zero and the experimental graph stops at the current sample. When the coil crosses the boundary, show the change at the coil and the meter and extend the graph to that moment.

## Browser helpers

Keep the apparatus, model, and presentation in the lesson. Reuse the fitting browser primitives from [simulation.js](../assets/simulation.js).

- `LessonSimulation.attachDrag(handle, handlers)` handles mouse, pen, and touch with pointer capture. Return the gesture origin from `start(event)` and update the model target from `move(event, origin)`. Optional `end(event, origin)` and `cancel(origin)` callbacks let the lesson finish or interrupt a gesture. Use `touch-action: none` on the drag target and give it a keyboard action and a visible focus indicator. A lesson that uses both dragging and reset can call `drag.cancel()` before resetting state.
- `LessonSimulation.canvasContext(canvas, width?, height?)` fits a 2D canvas to its CSS size and the device pixel ratio. Size the canvas with CSS. Supply logical drawing dimensions for a fixed coordinate system. The helper returns `null` if the canvas is hidden or its 2D context is unavailable.
- `LessonSimulation.createSimulation(initialState, { advance, render })` creates state from a factory and schedules frames on demand. Mutate the same state from input handlers and call `simulation.wake()`. The `advance(state, dt)` callback receives elapsed seconds and returns whether another frame is needed. `render(state)` updates the graphics and readouts. `simulation.reset()` replaces the state, cancels the pending frame, and renders the initial pose.

To bundle these helpers, place `<!-- lesson-simulation -->` above the lesson script and run `node scripts/embed-simulation.mjs path/to/lesson.html` from the skill folder. Re-running refreshes the embedded helpers. The exported HTML contains the graphics, logic, and helpers it uses.

## Reusable interactions

Add component names to the marker, as in `<!-- lesson-simulation: plot, orbit -->`. The embed script includes the base helpers and the named components. The [editable example](../examples/interaction-components.html) shows the components together. Copy it to your working directory and run the embed script before opening it. Reuse the code for the needed activity and author its own model, text, and visuals.

| Use | API |
| --- | --- |
| Let the learner probe a model or compare series on a fixed scale | `LessonPlot.draw(canvas, { x, y, series, probe?, label? })` draws on increasing inclusive axis ranges. Each series supplies a color and `[x, y]` points, with `null` marking a gap. Store the returned plot area. Call `LessonPlot.attachProbe(canvas, { min, max, step, area, value, change })` to map drag input and keys to the same model. Supply `area()` and `value()` callbacks for the current layout and model value. Give the canvas a focusable slider role and update its accessible value and visible readout in `change`. |
| Draw a rotatable geometric figure | `LessonOrbit.attach(surface, { yaw?, pitch?, change })` handles drag, arrows, and Home. `LessonOrbit.project(point, view, { width, height, distance?, scale? })` maps a 3D point to canvas coordinates and a camera depth. Use the depth to order lines or faces where helpful. Points behind the near plane return `null`. Keep a lesson's scene within the camera's view or handle that case when drawing. This projection helper suits geometry and diagrams. |
| Reveal evidence, diagram parts, or procedure steps in order | `LessonSteps.attach({ previous, next, count, render })` owns the current index and updates the buttons. Call `goTo(index)` for a lesson cue and `reset()` to restore the start. Use `render(index)` to show the relevant content and update a visible step label. |
| Let students play, pause, inspect, and replay an animation | `LessonTimeline.attach({ play, seek, duration, render })` binds a toggle button and a range input to a duration in seconds. Use `render(time, playing)` to draw any point in the lesson's demonstration. Seeking pauses at the selected time. Playing from the end restarts the sequence. The returned controller also provides `seek(seconds)`, `reset()` and `dispose()`. |

Use CSS to size canvases and redraw on resize. Scope `touch-action: none` to the drag surface. The plot probe returns a cleanup function. Orbit and steps expose `dispose()` for mounted scenes that will be removed.

Use one state for connected graphics, graphs, and readings. For a controlled comparison, compute the expected measurement from the model over the whole trial. Display frames can then sample that model without changing the result when the browser renders at a different rate.

## Verify the export

After the [source review](../SKILL.md#review-and-verify) passes, load the actual HTML offline. Operate the apparatus as a learner would and inspect the setup, a meaningful intermediate pose, and the settled result. Check that the apparatus, control, and evidence stay readable together. Derive expected readings from the model or source and check them at the intended viewport sizes.

For a recording, inspect the graph at startup and during the run. Check a moment before the causal event and a moment during or just after it. Verify that the trace extends only through recorded samples, that gaps survive jumps, and that reset or changed conditions give the intended record. A correct cursor or number alone cannot verify what the graph reveals.

For comparison presets, run the contrasting setups and check the conditions shown beside each result. Confirm that a new setup starts with the intended state and that the comparison uses the intended variables, units, and scale. Switch back once and check that a previous reading is shown only when its run is explicitly retained for comparison.

With the local Playwright dependencies installed, use the [export checker](../scripts/verify-simulation.mjs) for desktop and phone checks. For a PC-only lesson, use the session's browser tools at the intended desktop size.

```sh
node scripts/verify-simulation.mjs lesson.html checks.mjs storyboard/
```

The check module supplies the actions and expectations for that lesson. Each numbered reading selector should match one visible element containing the signed number. Keep the unit in an adjacent element or assert a combined label in the check function. At a one-screen checkpoint, pass `inViewport` with selectors for the navigation, essential controls, and evidence that must fit together. The checker tests their bounds without scrolling and captures the current viewport. For other checkpoints, use `figure` for a specific screenshot target or omit it for a full-page screenshot. The session's browser tools can perform the same checks.

```js
export default async function exercise({ page, checkpoint, viewport }) {
  const magnet = page.getByRole("slider", { name: "Magnet" });
  await checkpoint("start", {
    inViewport: viewport.width >= 768 ? ["#lesson-nav", "#magnet", "#voltage"] : [],
  });
  await magnet.press("ArrowRight");
  await page.waitForFunction(() => {
    const position = document.querySelector("#magnet").getAttribute("aria-valuenow");
    return position === "10" && document.querySelector("#motion").textContent === "Stopped";
  });
  await checkpoint("after-step", {
    readings: [{ selector: "#voltage", between: [0, 0] }],
  });
}
```
