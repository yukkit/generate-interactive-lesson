async function inspectInViewport(locator, readText) {
  return locator.filter({ visible: true }).evaluateAll(async (nodes, readText) => {
    const candidates = nodes.filter(node => {
      for (let parent = node; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).opacity === "0") return false;
      }
      return true;
    });
    if (!candidates.length) return null;

    // The implicit root also includes clipping outside an embedded figure's frame.
    const entries = await new Promise(resolve => {
      const observed = new Map();
      function finish() {
        clearTimeout(timeout);
        observer.disconnect();
        resolve([...observed.values()]);
      }
      const observer = new IntersectionObserver(changes => {
        for (const entry of changes) observed.set(entry.target, entry);
        if (observed.size === candidates.length) finish();
      });
      // Chromium may withhold the first entry while an embedding frame is hidden.
      const timeout = setTimeout(finish, 3000);
      candidates.forEach(node => observer.observe(node));
    });
    const matches = entries.filter(({ target, isIntersecting, boundingClientRect: box, intersectionRect: clip }) =>
      target.isConnected && isIntersecting && clip.width > 0 && clip.height > 0 &&
      clip.width >= box.width - 1 && clip.height >= box.height - 1);
    if (matches.length !== 1) return null;
    const { target } = matches[0];
    if (!readText) return true;
    if (!(target instanceof HTMLElement)) return target.textContent;
    const { overflowX, overflowY } = getComputedStyle(target);
    if ((overflowX !== "visible" && target.scrollWidth > target.clientWidth + 1) ||
        (overflowY !== "visible" && target.scrollHeight > target.clientHeight + 1)) return null;
    return target.innerText;
  }, readText);
}

export async function fitsViewport(locator) {
  return (await inspectInViewport(locator, false)) === true;
}

export async function readVisibleNumber(locator) {
  const displayed = await inspectInViewport(locator, true);
  const text = (displayed ?? "").normalize("NFKC").trim().replace("−", "-").replace(",", ".");
  const actual = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
  return { text, actual: Number.isFinite(actual) ? actual : null };
}
