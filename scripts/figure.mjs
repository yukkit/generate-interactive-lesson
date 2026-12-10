import { evaluateExpression } from "./expression.mjs";

const scaffold = `
project(x, y, z, yaw = .6, pitch = .32, distance = 7) {
  const side = Math.cos(yaw) * x + Math.sin(yaw) * z;
  const depth = -Math.sin(yaw) * x + Math.cos(yaw) * z;
  const vertical = Math.cos(pitch) * y - Math.sin(pitch) * depth;
  const forward = Math.sin(pitch) * y + Math.cos(pitch) * depth;
  const scale = 110 / Math.max(.15, distance - forward);
  return [320 + side * scale, 225 - vertical * scale];
},
`;

const svg = "http://www.w3.org/2000/svg";

export function figureDocument(dimension, body, code) {
  if (typeof body !== "string" || !body.trim() || typeof code !== "string" || !code.trim() ||
      body.length > 250000 || code.length > 500000 || /<\/?script\b|<\/?(?:html|body|base)\b/i.test(body) || /<\/script/i.test(code)) {
    throw new Error("Figure must supply a scaffold fragment and an inline render function");
  }
  return `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;height:100%;font:16px system-ui} #diagram{height:100%;width:100%;display:grid;place-items:center}
#diagram svg,#diagram canvas{max-width:100%;max-height:100%;display:block}</style>
<div id="diagram" data-lesson-rendered="false">${body}</div>
<script>
const LessonFigure = Object.freeze({
  stage: document.getElementById("diagram"),
  svg(name) { return document.createElementNS(${JSON.stringify(svg)}, name); },
  evaluate: ${evaluateExpression.toString()},
  change(control, value, epoch) {
    if (epoch === undefined) return;
    window.parent.postMessage({ type: "lesson-figure-control", epoch, control, value }, "*");
  },
  ${dimension === "3d" ? scaffold.trim() : ""}
});
${code}
window.addEventListener("message", event => {
  if (event.source !== window.parent || event.data?.type !== "lesson-figure-state") return;
  render(event.data, LessonFigure);
  LessonFigure.stage.dataset.lessonRendered = String(event.data.epoch);
  LessonFigure.stage.dataset.lessonReadingState = JSON.stringify([event.data.epoch, event.data.values]);
});
</script>`;
}
