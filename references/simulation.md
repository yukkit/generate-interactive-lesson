# Custom simulations

Design the experience around the learner’s action. Keep the apparatus, model, and presentation in the lesson. Reuse the fitting browser primitives from [simulation.js](../assets/simulation.js).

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

After the [source review](../SKILL.md#review-and-verify) passes, load the actual HTML offline. Operate the scene as a learner would. Check start, mid-action poses where details may overlap or clip, and the result and reset. For measurements, check a few meaningful readings or ranges in the visible interface. Allow each action to reach the intended state before measuring it. Inspect the screenshots at both widths for occlusion, visual ordering, and readability.

With the local Playwright dependencies installed, use the [export checker](../scripts/verify-simulation.mjs).

```sh
node scripts/verify-simulation.mjs lesson.html checks.mjs storyboard/
```

The check module supplies the actions and expectations for that lesson. Each numbered reading selector should match one visible element containing the signed number. Keep the unit in an adjacent element or assert a combined label in the check function. Use `figure` for a specific screenshot target, or omit it for a full-page screenshot. The session's browser tools can perform the same checks.

```js
export default async function exercise({ page, checkpoint }) {
  const magnet = page.getByRole("slider", { name: "Magnet" });
  await checkpoint("start");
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
