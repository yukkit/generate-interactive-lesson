const colors = { ink: "#1f3a49", quiet: "#526f79", grid: "#bfd1d4", blue: "#226a96", orange: "#b45724", green: "#307b63", lilac: "#7657a1", paper: "#f8fbfa" };
const svg = document.querySelector("svg");
const panel = document.getElementById("controls");
const result = document.getElementById("result");
const namespace = "http://www.w3.org/2000/svg";
const definitions = Object.fromEntries(spec.controls.map(control => [control.id, control]));
const initial = Object.fromEntries(spec.controls.map(control => [control.id, control.initial]));
let pose = { scene: "lab", values: initial, parts: ["model","guide","result"], highlight: [], interactive: Object.keys(initial) };
let drag;
let frame;
let tick = 0;
const widgets = new Map();
const handles = new Map();
const shownHandles = new Set();
const groups = {};
const limit = (x, a, b) => Math.min(b, Math.max(a, x));
const f = (x, places = 2) => Number(x).toFixed(places);
const pi = Math.PI;
const points = items => items.map(point => point.join(",")).join(" ");
const line = (x1, y1, x2, y2, color = colors.ink, options = {}) => shape("line", { x1, y1, x2, y2, stroke: color, "stroke-width": 2, ...options });
const path = (d, attrs = {}) => shape("path", { d, fill: "none", stroke: colors.ink, "stroke-width": 2.5, ...attrs });
const poly = (coords, fill, stroke = colors.ink, options = {}) => shape("polygon", { points: points(coords), fill, stroke, "stroke-width": 2, ...options });
const circle = (cx, cy, r, fill, options = {}) => shape("circle", { cx, cy, r, fill, ...options });
const rect = (x, y, width, height, fill, options = {}) => shape("rect", { x, y, width: Math.max(0,width), height: Math.max(0,height), fill, rx: 3, ...options });
const label = (x, y, text, options = {}) => shape("text", { x, y, fill: colors.ink, "font-size": 18, ...options }, text, groups.guide);
const center = (x, y, text, options = {}) => label(x, y, text, { "text-anchor": "middle", ...options });
const soft = (x, y, text) => label(x, y, text, { fill: colors.quiet });
const arrow = (x1, y1, x2, y2, color = colors.ink) => {
  line(x1, y1, x2, y2, color, { "stroke-width": 3 });
  const angle = Math.atan2(y2-y1,x2-x1);
  poly([[x2,y2],[x2-10*Math.cos(angle-.43),y2-10*Math.sin(angle-.43)],[x2-10*Math.cos(angle+.43),y2-10*Math.sin(angle+.43)]], color, color);
};
function shape(kind, attrs, text, parent = groups.model) {
  const item = document.createElementNS(namespace, kind);
  for (const [key,value] of Object.entries(attrs)) item.setAttribute(key,value);
  if (text !== undefined) item.textContent = text;
  parent.append(item);
  return item;
}
function series(fn, start, end, n = 80) {
  return Array.from({length:n+1},(_,i)=>fn(start+(end-start)*i/n));
}
function plot(coords, color = colors.blue, options = {}) {
  shape("polyline",{points:points(coords),fill:"none",stroke:color,"stroke-width":3,...options});
}
function note(text) {
  if (result.textContent !== text) result.textContent = text;
}
function nudge(control, value, delta) {
  if (control.type === "range") return rounded(control, value + delta * control.step);
  if (control.type === "select") {
    const index = control.options.findIndex(item => item.value === value);
    return control.options[(index + delta + control.options.length) % control.options.length].value;
  }
  return !value;
}
function rounded(control,value) {
  return Number(limit(control.min + Math.round((value-control.min)/control.step)*control.step,control.min,control.max).toFixed(8));
}
function commit(id,value,epoch=pose.epoch) {
  if (!pose.interactive.includes(id) || epoch !== pose.epoch || pose.values[id] === value) return;
  pose = { ...pose, values: { ...pose.values, [id]:value } };
  draw();
  if (epoch !== undefined) parent.postMessage({type:"lesson-figure-control",epoch,control:id,value},"*");
}
function handle(id,x,y,by,linked) {
  if (definitions[id].gesture?.type !== "drag" || !pose.interactive.includes(id)) return;
  const node=handles.get(id)?.node ?? shape("circle",{r:15,stroke:colors.blue,"stroke-width":2.5,fill:colors.paper,
    tabindex:0,role:"slider","aria-label":definitions[id].label,
    "aria-valuemin":definitions[id].min,"aria-valuemax":definitions[id].max,"data-lesson-control":id, cursor:"grab"},undefined,groups.handles);
  node.setAttribute("cx",x);
  node.setAttribute("cy",y);
  node.setAttribute("aria-valuenow",pose.values[id]);
  handles.set(id,{node,by,linked});
  shownHandles.add(id);
}
function svgPoint(event) {
  return new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
}
svg.addEventListener("pointerdown", event => {
  const id = event.target.dataset.lessonControl;
  const handle = handles.get(id);
  if (event.button !== 0 || drag || !handle) return;
  drag = { id, pointer:event.pointerId, start:svgPoint(event), value:pose.values[id], epoch:pose.epoch, by:handle.by };
  if (handle.linked && pose.interactive.includes(handle.linked.id)) {
    drag.linked={ ...handle.linked, value:pose.values[handle.linked.id] };
  }
  svg.setPointerCapture(event.pointerId);
});
function preview(event) {
  const p=svgPoint(event);
  const position=({id,value,by})=>[id,rounded(definitions[id],value+(p.x-drag.start.x)*by[0]+(p.y-drag.start.y)*by[1])];
  return Object.fromEntries([drag,...(drag.linked?[drag.linked]:[])].map(position));
}
svg.addEventListener("pointermove", event => {
  if (event.pointerId === drag?.pointer && pose.epoch === drag.epoch) draw({ ...pose.values,...preview(event) });
});
svg.addEventListener("pointerup", event => {
  if (event.pointerId !== drag?.pointer) return;
  const {epoch}=drag;
  const values=preview(event);
  drag=undefined;
  for (const [id,value] of Object.entries(values)) commit(id,value,epoch);
  draw();
});
svg.addEventListener("lostpointercapture", event => {
  if (event.pointerId === drag?.pointer) { drag=undefined; draw(); }
});
svg.addEventListener("keydown", event => {
  const id=event.target.dataset.lessonControl;
  const change={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[event.key];
  if (!handles.has(id) || change === undefined) return;
  event.preventDefault();
  commit(id,nudge(definitions[id],pose.values[id],change));
});
for (const control of spec.controls) {
  if (control.gesture.type === "drag") continue;
  const row=document.createElement("label");
  row.append(control.label);
  const tag=control.type === "select" ? "select" : control.editor ? "textarea" : "input";
  const input=document.createElement(tag);
  const widgetsOut=document.createElement("output");
  input.dataset.lessonControl=control.id;
  input.setAttribute("aria-label",control.label);
  if (control.type === "range") {
    input.type="range";
    for (const key of ["min","max","step"]) input[key]=control[key];
  } else if (control.type === "select") {
    for (const item of control.options) input.add(new Option(item.label,item.value));
  } else if (control.type === "toggle") {
    input.type="checkbox";
  } else if (tag === "input") input.type="text";
  else { input.rows=2; input.spellcheck=false; }
  if (control.type === "text") input.maxLength=control.maxLength ?? 200;
  input.addEventListener("input",()=>commit(control.id,
    control.type === "toggle" ? input.checked : control.type === "range" ? Number(input.value) : input.value));
  row.append(input,widgetsOut);
  panel.append(row);
  widgets.set(control.id,{input,widgetsOut});
}
function draw(values=pose.values) {
  shownHandles.clear();
  const opacity = id => pose.highlight.length && !pose.highlight.includes(id) ? .38 : 1;
  for (const id of ["model","guide"]) {
    groups[id] ??= shape("g", { "data-part":id },undefined,svg);
    groups[id].replaceChildren();
    groups[id].setAttribute("opacity",opacity(id));
    groups[id].setAttribute("display",pose.parts.includes(id)?"inline":"none");
  }
  groups.handles ??= shape("g",{},undefined,svg);
  result.style.opacity=opacity("result");
  result.classList.toggle("focused",pose.highlight.includes("result"));
  result.hidden=!pose.parts.includes("result");
  for (const control of spec.controls) {
    const widget=widgets.get(control.id);
    if (!widget) continue;
    const value=pose.values[control.id];
    const {input,widgetsOut}=widget;
    if (control.type === "toggle") input.checked=value;
    else if (input.value !== String(value)) input.value=value;
    input.disabled=!pose.interactive.includes(control.id);
    widgetsOut.textContent=control.type === "range" ? value + (control.unit ?? "") : "";
  }
  render(values,pose.scene);
  for(const [id,{node}] of handles){
    if(!shownHandles.has(id)){node.remove();handles.delete(id);}
  }
}
addEventListener("message", ({source,data}) => {
  if (source !== parent || data?.type !== "lesson-figure-state") return;
  if (pose.epoch !== data.epoch) drag=undefined;
  pose=data;
  if (frame) cancelAnimationFrame(frame);
  draw();
  if (animate && pose.scene === "lab" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let last=0;
    const step=now=>{
      if (now-last>=65) { tick=now/1000; if (!drag) draw(); last=now; }
      frame=requestAnimationFrame(step);
    };
    frame=requestAnimationFrame(step);
  }
});
draw();
