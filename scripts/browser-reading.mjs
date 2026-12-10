export async function readVisibleNumber(locator) {
  const displayed = await locator.filter({ visible: true }).evaluateAll(nodes => {
    function visibleText(node) {
      const value = node.getBoundingClientRect();
      const clip = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      for (let parent = node; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.opacity === "0") return null;
        if (parent === node) continue;
        const box = parent.getBoundingClientRect();
        if (style.overflowX !== "visible") {
          clip.left = Math.max(clip.left, box.left);
          clip.right = Math.min(clip.right, box.right);
        }
        if (style.overflowY !== "visible") {
          clip.top = Math.max(clip.top, box.top);
          clip.bottom = Math.min(clip.bottom, box.bottom);
        }
      }
      if (value.left < clip.left - 1 || value.right > clip.right + 1 ||
          value.top < clip.top - 1 || value.bottom > clip.bottom + 1) return null;
      return node instanceof HTMLElement ? node.innerText : node.textContent;
    }
    const readings = nodes.map(visibleText).filter(value => value !== null);
    return readings.length === 1 ? readings[0] : "";
  });
  const text = (displayed ?? "").normalize("NFKC").trim().replace("−", "-").replace(",", ".");
  const actual = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
  return { text, actual: Number.isFinite(actual) ? actual : null };
}
