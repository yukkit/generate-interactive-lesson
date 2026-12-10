"use strict";
const LessonSimulation = (() => {
  function canvasContext(canvas, width, height) {
    const box = canvas.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixelsWide = Math.max(1, Math.round(box.width * ratio));
    const pixelsHigh = Math.max(1, Math.round(box.height * ratio));
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.setTransform(pixelsWide / (width ?? box.width), 0, 0, pixelsHigh / (height ?? box.height), 0, 0);
    return context;
  }

  function attachDrag(handle, { start, move, end, cancel }) {
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let active;

    function cancelDrag() {
      if (!active) return;
      const { id, origin } = active;
      active = undefined;
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
      cancel?.(origin);
    }

    handle.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || active) return;
      handle.setPointerCapture(event.pointerId);
      active = { id: event.pointerId, origin: start(event) };
    }, options);
    handle.addEventListener("pointermove", event => {
      if (active?.id === event.pointerId) move(event, active.origin);
    }, options);
    handle.addEventListener("pointerup", event => {
      if (active?.id !== event.pointerId) return;
      const { origin } = active;
      active = undefined;
      move(event, origin);
      end?.(event, origin);
    }, options);
    for (const type of ["pointercancel", "lostpointercapture"]) {
      handle.addEventListener(type, event => {
        if (active?.id === event.pointerId) cancelDrag();
      }, options);
    }
    handle.ownerDocument.defaultView.addEventListener("blur", cancelDrag, options);

    return Object.freeze({
      get active() { return Boolean(active); },
      cancel: cancelDrag,
      dispose() {
        cancelDrag();
        listeners.abort();
      },
    });
  }

  function createSimulation(initialState, { advance, render, maxStep = .04 }) {
    let state = initialState();
    let frame = null;
    let previousTime;

    function tick(now) {
      frame = null;
      const dt = previousTime === undefined ? 0 : Math.min(maxStep, (now - previousTime) / 1000);
      previousTime = now;
      const needsFrame = advance(state, dt);
      render(state);
      if (needsFrame) wake();
      else previousTime = undefined;
    }

    function wake() {
      if (frame === null) frame = requestAnimationFrame(tick);
    }

    function reset() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      previousTime = undefined;
      state = initialState();
      render(state);
    }

    return Object.freeze({
      get state() { return state; },
      wake,
      reset,
    });
  }

  return Object.freeze({ canvasContext, attachDrag, createSimulation });
})();
