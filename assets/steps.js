const LessonSteps = (() => {
  function attach({ previous, next, count, render }) {
    if (!Number.isInteger(count) || count < 1) throw new RangeError("A sequence needs at least one step");
    const listeners = new AbortController();
    let current = 0;
    function goTo(index) {
      if (!Number.isInteger(index) || index < 0 || index >= count) return;
      current = index;
      previous.setAttribute("aria-disabled", String(current === 0));
      next.setAttribute("aria-disabled", String(current === count - 1));
      render(current);
    }
    const options = { signal: listeners.signal };
    previous.addEventListener("click", () => goTo(current - 1), options);
    next.addEventListener("click", () => goTo(current + 1), options);
    goTo(0);
    return Object.freeze({
      get current() { return current; },
      goTo,
      reset: () => goTo(0),
      dispose: () => listeners.abort(),
    });
  }

  return Object.freeze({ attach });
})();
