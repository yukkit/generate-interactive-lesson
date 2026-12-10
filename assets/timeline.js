const LessonTimeline = (() => {
  function attach({ play, seek, duration, render }) {
    if (!Number.isFinite(duration) || duration <= 0) throw new RangeError("A timeline needs a positive duration");
    const listeners = new AbortController();
    let disposed = false;
    let startedAt = 0;
    seek.min = "0";
    seek.max = String(duration);
    seek.step = "any";

    function draw({ time, playing }) {
      if (disposed) return;
      play.setAttribute("aria-pressed", String(playing));
      seek.value = String(time);
      render(time, playing);
    }

    const elapsed = () => Math.min((performance.now() - startedAt) / 1000, duration);
    const simulation = LessonSimulation.createSimulation(() => ({ time: 0, playing: false }), {
      advance(state) {
        if (!state.playing) return false;
        state.time = elapsed();
        state.playing = state.time < duration;
        return state.playing;
      },
      render: draw,
    });
    function setTime(seconds) {
      if (!Number.isFinite(seconds) || disposed) return;
      const state = simulation.state;
      state.playing = false;
      state.time = Math.max(0, Math.min(seconds, duration));
      draw(state);
    }
    play.addEventListener("click", () => {
      const state = simulation.state;
      if (state.playing) {
        state.time = elapsed();
        state.playing = false;
      } else {
        if (state.time === duration) state.time = 0;
        startedAt = performance.now() - state.time * 1000;
        state.playing = true;
        simulation.wake();
      }
      draw(state);
    }, { signal: listeners.signal });
    seek.addEventListener("input", () => setTime(seek.valueAsNumber), { signal: listeners.signal });
    simulation.reset();
    return Object.freeze({
      get time() { return simulation.state.time; },
      seek: setTime,
      reset: simulation.reset,
      dispose() {
        disposed = true;
        simulation.state.playing = false;
        listeners.abort();
      },
    });
  }
  return Object.freeze({ attach });
})();
