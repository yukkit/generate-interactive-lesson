"use strict";
const get = id => document.getElementById(id);
const { plan, content } = JSON.parse(get("data").textContent);
const chinese = navigator.language.toLowerCase().startsWith("zh");
document.documentElement.lang = chinese ? "zh-Hans" : "en";
const t = (zh, en) => chinese ? zh : en;
const labels = {
  "editor-name": t("课件编辑", "Lesson editor"), "steps-label": t("课节", "Steps"),
  "edit-label": t("编辑当前课节", "Edit this step"), "preview-label": t("学生预览", "Student preview"),
  publish: t("验证并另存", "Verify and save copy"), refresh: t("更新预览", "Refresh preview"),
  download: t("下载课件 HTML", "Download lesson HTML"),
};
for (const [id, text] of Object.entries(labels)) get(id).textContent = text;
get("lesson").textContent = plan.title;
get("preview").title = labels["preview-label"];
document.title = `${labels["editor-name"]} · ${plan.title}`;
const steps = plan.acts.flatMap(act => act.beats).filter(beat => beat.type !== "branch");
let current = plan.start;
let busy = false;
let dirty = false;
let exported = false;
let pendingUploads = 0;
const changes = { beats: {}, figures: {} };
const links = new Map();

function status(message, error = false) {
  get("status").textContent = message;
  get("status").toggleAttribute("data-error", error);
}

function field(parent, title, value, change, { multiline = false, type = "text" } = {}) {
  const label = document.createElement("label");
  const input = document.createElement(multiline ? "textarea" : "input");
  if (multiline) input.rows = 3;
  else input.type = type;
  if (type === "number") input.step = "any";
  input.value = value ?? "";
  input.addEventListener("input", () => {
    change(type === "number" ? input.valueAsNumber : input.value);
    dirty = true;
  });
  label.append(title, input);
  parent.append(label);
  return input;
}

function group(parent, title) {
  const box = document.createElement("fieldset");
  const caption = document.createElement("legend");
  caption.textContent = title;
  box.append(caption);
  parent.append(box);
  return box;
}

function renderFields() {
  const parent = get("fields");
  const base = content.beats[current];
  const draft = changes.beats[current] ??= {};
  const beat = { ...base, ...draft };
  const purpose = steps.find(step => step.id === current).visual;
  get("purpose").hidden = !purpose;
  get("purpose").textContent = purpose ?? "";
  parent.replaceChildren();
  for (const [key, label] of [["title", t("标题", "Title")], ["text", t("学生看到的文字", "Student-facing text")], ["hint", t("提示", "Hint")]]) {
    field(parent, label, beat[key], value => { draft[key] = value; if (key === "title") links.get(current).textContent = value || base.title; },
      { multiline: key !== "title" });
  }
  for (const [index, choice] of (beat.choices ?? []).entries()) {
    const values = () => draft.choices ??= structuredClone(base.choices);
    const box = group(parent, t(`选项 ${index + 1}`, `Option ${index + 1}`));
    field(box, t("选项文字", "Choice text"), choice.label, value => { values()[index].label = value; });
    field(box, t("作答反馈", "Answer feedback"), choice.feedback, value => { values()[index].feedback = value; }, { multiline: true });
    const label = document.createElement("label");
    label.className = "radio";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "correct";
    radio.checked = choice.correct;
    radio.addEventListener("change", () => {
      const choices = values();
      const former = choices.find(item => item.correct);
      if (choices[index].misconception) {
        former.misconception = choices[index].misconception;
        delete choices[index].misconception;
        status(t("已将补救路径移到原正确选项。", "Moved the remediation route to the former correct choice."));
      }
      choices.forEach((item, i) => { item.correct = i === index; });
      dirty = true;
    });
    label.append(radio, t("设为正确答案", "Correct answer"));
    box.append(label);
  }
  if (beat.response || beat.reflection) {
    const key = beat.response ? "response" : "reflection";
    const settings = beat[key];
    const values = () => draft[key] ??= structuredClone(base[key]);
    const box = group(parent, t("作答", "Written response"));
    field(box, t("输入框标签", "Answer label"), settings.label, value => { values().label = value; });
    if (beat.reflection) {
      field(box, t("自评参考", "Self-review guidance"), settings.review, value => { values().review = value; }, { multiline: true });
    } else {
      for (const [name, label] of [["correctFeedback", t("正确反馈", "Correct feedback")], ["wrongFeedback", t("错误反馈", "Incorrect feedback")]]) {
        field(box, label, settings[name], value => { values()[name] = value; }, { multiline: true });
      }
      if (settings.between) settings.between.forEach((bound, index) =>
        field(box, index ? t("数值上限", "Maximum") : t("数值下限", "Minimum"), bound,
          value => { values().between[index] = value; }, { type: "number" }));
      if (settings.values) field(box, t("可接受答案（每行一项）", "Accepted answers (one per line)"), settings.values.join("\n"),
        value => { values().values = value.split("\n").map(item => item.trim()).filter(Boolean); }, { multiline: true });
      settings.samples.forEach((sample, index) => field(box, index ? t("错误示例", "Incorrect example") : t("正确示例", "Correct example"),
        sample, value => { values().samples[index] = value; }));
    }
  }
  const figureId = beat.figure?.id;
  if (figureId) {
    const figure = content.figures[figureId];
    const change = changes.figures[figureId] ??= {};
    const shared = Object.values(content.beats).filter(item => item.figure?.id === figureId).length > 1;
    const box = group(parent, shared ? t("共用图形", "Shared figure") : t("图形", "Figure"));
    field(box, t("图题", "Figure caption"), change.title ?? figure.title, value => { change.title = value; });
    if (figure.file) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const filename = document.createElement("span");
      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = t("还原原文件", "Restore original file");
      reset.hidden = !change.upload;
      reset.addEventListener("click", () => {
        delete change.upload;
        input.value = "";
        filename.textContent = "";
        reset.hidden = true;
        dirty = true;
      });
      filename.textContent = change.upload?.name ?? "";
      input.type = "file";
      input.accept = figure.kind === "html" ? ".html,.htm" : ".png,.jpg,.jpeg,.webp,.gif,.svg";
      input.addEventListener("change", () => {
        const file = input.files[0];
        if (!file) return;
        if (file.size > 16 * 1024 * 1024) {
          status(t("替换文件须小于 16 MB。", "Choose a replacement smaller than 16 MB."), true);
          return;
        }
        const reader = new FileReader();
        pendingUploads++;
        reset.disabled = true;
        get("publish").disabled = get("refresh").disabled = true;
        reader.onload = () => {
          change.upload = { name: file.name, data: reader.result.split(",")[1] };
          filename.textContent = file.name;
          reset.hidden = false;
          dirty = true;
        };
        reader.onerror = () => status(t("无法读取这个文件。", "Could not read the file."), true);
        reader.onloadend = () => {
          reset.disabled = false;
          pendingUploads--;
          if (!pendingUploads && !busy) {
            get("refresh").disabled = false;
            get("publish").disabled = exported;
          }
        };
        reader.readAsDataURL(file);
      });
      label.append(t("替换文件", "Replace file"), input, filename);
      box.append(label, reset);
    }
  }
}

async function apply(publish) {
  if (busy || pendingUploads || (publish && exported)) return;
  busy = true;
  get("publish").disabled = get("refresh").disabled = true;
  const details = get("edit");
  details.inert = true;
  get("steps").inert = true;
  status(publish ? t("正在验证所有课节…", "Verifying every step…") : t("正在生成预览…", "Rendering preview…"));
  try {
    const response = await fetch(publish ? "/publish" : "/preview", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ beat: current, ...changes }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error([result.error, ...(result.issues ?? []).filter(item => item.severity === "error")
      .map(item => [item.beat, item.message].filter(Boolean).join(" · "))].join("\n"));
    if (publish) {
      exported = true;
      dirty = false;
      const download = get("download");
      download.href = result.download;
      download.hidden = false;
      status(`${t("已验证并另存", "Verified and saved")} · ${result.path}`);
    } else {
      get("preview").srcdoc = result.html;
      status(t("预览已更新", "Preview updated"));
    }
  } catch (error) {
    status(error.message, true);
  } finally {
    busy = false;
    get("refresh").disabled = false;
    get("publish").disabled = exported;
    details.inert = exported;
    get("steps").inert = false;
  }
}

for (const step of steps) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = content.beats[step.id].title;
  button.addEventListener("click", () => {
    links.get(current).removeAttribute("aria-current");
    current = step.id;
    button.setAttribute("aria-current", "step");
    renderFields();
    void apply(false);
  });
  links.set(step.id, button);
  get("steps").append(button);
}
links.get(current).setAttribute("aria-current", "step");
renderFields();
get("edit").addEventListener("submit", event => { event.preventDefault(); void apply(false); });
get("publish").addEventListener("click", () => void apply(true));
window.addEventListener("beforeunload", event => { if (dirty) event.preventDefault(); });
void apply(false);
