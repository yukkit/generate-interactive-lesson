const LessonOrbit = (() => {
  function project([x, y, z], { yaw, pitch }, { width, height, distance = 5, scale = Math.min(width, height) }) {
    const horizontal = x * Math.cos(yaw) - z * Math.sin(yaw);
    const longitudinal = x * Math.sin(yaw) + z * Math.cos(yaw);
    const vertical = y * Math.cos(pitch) - longitudinal * Math.sin(pitch);
    const depth = distance - (y * Math.sin(pitch) + longitudinal * Math.cos(pitch));
    if (depth <= 0.01) return null;
    return { x: width / 2 + horizontal * scale / depth, y: height / 2 - vertical * scale / depth, depth };
  }

  function attach(surface, { yaw = 0, pitch = 0, turn = 0.007, change }) {
    const listeners = new AbortController();
    const limit = Math.PI / 2 - .01;
    const clamp = angle => Math.max(-limit, Math.min(limit, angle));
    let view = Object.freeze({ yaw, pitch: clamp(pitch) });
    const initial = view;
    function rotate(yaw, pitch) {
      view = Object.freeze({ yaw, pitch: clamp(pitch) });
      change(view);
    }
    const drag = LessonSimulation.attachDrag(surface, {
      start(event) {
        surface.focus({ preventScroll: true });
        return { x: event.clientX, y: event.clientY, view };
      },
      move(event, origin) {
        rotate(origin.view.yaw + (event.clientX - origin.x) * turn,
          origin.view.pitch + (event.clientY - origin.y) * turn);
      },
    });
    function reset() {
      drag.cancel();
      rotate(initial.yaw, initial.pitch);
    }
    surface.addEventListener("keydown", event => {
      const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const offset = offsets[event.key];
      if (!offset && event.key !== "Home") return;
      event.preventDefault();
      if (offset) rotate(view.yaw + offset[0] * .14, view.pitch + offset[1] * .14);
      else reset();
    }, { signal: listeners.signal });
    return Object.freeze({
      get view() { return view; },
      reset,
      dispose() {
        drag.dispose();
        listeners.abort();
      },
    });
  }

  return Object.freeze({ project, attach });
})();
