(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const lesson = JSON.parse(get("course").textContent);
  const [primary, region] = lesson.language.toLowerCase().split("-");
  const han = primary === "zh";
  const traditional = han && ["hant", "tw", "hk", "mo"].includes(region);
  const copy = traditional ? {
    next: "繼續", retry: "查看提示", restart: "重新開始", back: "上一步", help: "學習提示", right: "答對了", wrong: "再想一想", ready: "已達成目標", waiting: "完成操作目標後繼續",
  } : han ? {
    next: "继续", retry: "查看提示", restart: "重新开始", back: "上一步", help: "学习提示", right: "答对了", wrong: "再想一想", ready: "已达成目标", waiting: "完成操作目标后继续",
  } : {
    next: "Continue", retry: "Review the hint", restart: "Start over", back: "Previous step", help: "Study help", right: "Correct", wrong: "Try again", ready: "Goal reached", waiting: "Meet the goal to continue",
  };

  const stage = get("stage");
  const article = get("beat");
  const SVG = "http://www.w3.org/2000/svg";
  const CHILD_POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
  const storageKey = `interactive-lesson/${lesson.id}/${lesson.revision}`;
  let history = [];
  let state = begin(lesson.start);
  let activeFigure;
  let paintFigure;

  function begin(id, skills = []) {
    let beat = lesson.beats[id];
    if (beat.type === "branch") {
      id = skills.includes(beat.skill) ? beat.ifMet : beat.ifMissing;
      beat = lesson.beats[id];
    }
    const values = Object.fromEntries((beat.controls ?? []).map(control => [control.id, control.initial]));
    return { id, skills, values, answer: null };
  }

  function validSnapshot(snapshot) {
    if (!snapshot || !Object.hasOwn(lesson.beats, snapshot.id) || !Array.isArray(snapshot.skills)) return false;
    const beat = lesson.beats[snapshot.id];
    return beat.type !== "branch" && snapshot.values && typeof snapshot.values === "object" &&
      (snapshot.answer === null || (Number.isInteger(snapshot.answer) && Boolean(beat.choices?.[snapshot.answer])));
  }

  function readProgress() {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (saved && validSnapshot(saved.state) && Array.isArray(saved.history) && saved.history.every(validSnapshot)) {
      ({ state, history } = saved);
    }
  }

  // Opaque preview frames can deny storage while playback still works within the session.
  try { readProgress(); } catch {}

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ state, history }));
    } catch {}
  }

  function go(id, skills = state.skills) {
    history.push(state);
    state = begin(id, skills);
    save();
    render(true);
  }

  function element(tag, text, className) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function action(label, handler, className = "primary") {
    const button = element("button", label, className);
    button.type = "button";
    button.addEventListener("click", handler);
    return button;
  }

  function svgFigure(figure) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", figure.viewBox.join(" "));
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", figure.title);
    stage.append(svg);
    return ({ scene, values, highlight }) => {
      const val = entry => typeof entry === "number" ? entry :
        Number(values[entry.control]) * (entry.scale ?? 1) + (entry.offset ?? 0);
      const visible = new Set(figure.scenes[scene]);
      const focused = new Set(highlight);
      svg.replaceChildren();
      for (const part of figure.parts) {
        if (!visible.has(part.id)) continue;
        const shape = document.createElementNS(SVG, part.type);
        shape.setAttribute("class", [part.tone, focused.size && !focused.has(part.id) ? "dim" : ""].join(" "));
        shape.setAttribute("data-part", part.id);
        for (const [key, entry] of Object.entries(part)) {
          if (["id", "type", "tone"].includes(key)) continue;
          if (key === "label") shape.textContent = entry;
          else if (key === "points") shape.setAttribute(key, entry.map(point => point.map(val).join(",")).join(" "));
          else shape.setAttribute(key, String(val(entry)));
        }
        svg.append(shape);
      }
    };
  }

  function htmlFigure(figure) {
    const frame = element("iframe");
    frame.title = figure.title;
    frame.setAttribute("sandbox", "allow-scripts");
    frame.referrerPolicy = "no-referrer";
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${CHILD_POLICY}">${figure.html}`;
    let ready = false;
    let current;
    const send = () => frame.contentWindow?.postMessage(current, "*");
    frame.addEventListener("load", () => {
      ready = true;
      if (current) send();
    });
    stage.append(frame);
    return pose => {
      current = { type: "lesson-figure-state", ...pose };
      if (ready) send();
    };
  }

  function figureFor(pose, time = 0) {
    const visible = Boolean(pose);
    get("visual").hidden = !visible;
    get("workspace").classList.toggle("solo", !visible);
    if (pose?.id !== activeFigure) {
      activeFigure = pose?.id;
      stage.replaceChildren();
      paintFigure = undefined;
      if (visible) {
        const figure = lesson.figures[pose.id];
        get("caption").textContent = figure.title;
        if (figure.kind === "image") {
          const img = element("img");
          img.alt = figure.title;
          img.src = figure.src;
          stage.append(img);
        } else {
          paintFigure = figure.kind === "svg" ? svgFigure(figure) : htmlFigure(figure);
        }
      }
    }
    if (paintFigure) {
      const cue = (lesson.beats[state.id].cues ?? []).findLast(item => item.at <= time);
      paintFigure({
        scene: pose.scene,
        values: { ...pose.values, ...state.values },
        highlight: cue?.highlight ?? pose.highlight ?? [],
      });
    }
  }

  function reached(beat) {
    const { control: id, equals } = beat.goal;
    const control = beat.controls.find(item => item.id === id);
    if (control.type === "toggle") return state.values[id] === equals;
    const stepIndex = value => Math.round((value - control.min) / control.step);
    return stepIndex(state.values[id]) === stepIndex(equals);
  }

  function renderExplore(beat) {
    const next = action(copy.next, () => {
      if (reached(beat)) go(beat.next);
    });
    const status = element("p", "", "goal");
    status.setAttribute("role", "status");
    function updateGate() {
      next.disabled = !reached(beat);
      const message = next.disabled ? copy.waiting : copy.ready;
      if (status.textContent !== message) status.textContent = message;
    }
    for (const control of beat.controls) {
      const row = element("div", undefined, "control");
      const label = element("label", control.label);
      const input = element("input");
      const id = `control-${control.id}`;
      label.htmlFor = id;
      input.id = id;
      if (control.type === "range") {
        const value = element("output");
        value.htmlFor = id;
        value.setAttribute("aria-live", "off");
        input.type = "range";
        input.min = control.min;
        input.max = control.max;
        input.step = control.step;
        input.value = state.values[control.id];
        const format = () => {
          value.textContent = `${input.value}${control.unit ? " " + control.unit : ""}`;
          input.setAttribute("aria-valuetext", value.textContent);
        };
        input.addEventListener("input", format);
        format();
        row.append(label, value, input);
      } else {
        input.type = "checkbox";
        input.checked = state.values[control.id];
        row.append(input, " ", label);
      }
      input.addEventListener("input", () => {
        state.values[control.id] = control.type === "range" ? input.valueAsNumber : input.checked;
        figureFor(beat.figure, article.querySelector("audio")?.currentTime ?? 0);
        updateGate();
        save();
      });
      article.append(row);
    }
    article.append(status, next);
    updateGate();
  }

  function renderQuestion(beat) {
    const choices = element("div", undefined, "choices");
    beat.choices.forEach((choice, index) => {
      const button = action(choice.label, () => {
        state.answer = index;
        save();
        render();
        get("feedback").focus();
      }, "choice");
      button.setAttribute("aria-pressed", String(state.answer === index));
      button.disabled = state.answer !== null;
      choices.append(button);
    });
    article.append(choices);
    if (state.answer === null) return;
    const choice = beat.choices[state.answer];
    const feedback = element("p", undefined, choice.correct ? "feedback correct" : "feedback");
    feedback.id = "feedback";
    feedback.tabIndex = -1;
    feedback.append(element("strong", choice.correct ? copy.right : copy.wrong), document.createElement("br"), choice.feedback);
    article.append(feedback, action(choice.correct ? copy.next : copy.retry, () => {
      const skills = choice.correct ? [...new Set([...state.skills, ...(beat.grants ?? [])])] : state.skills;
      go(choice.correct ? beat.next : beat.onWrong, skills);
    }));
  }

  function render(focus = false) {
    const beat = lesson.beats[state.id];
    article.dataset.beatId = beat.id;
    const heading = element("h2", beat.title);
    heading.tabIndex = -1;
    article.replaceChildren(heading, element("p", beat.text));
    figureFor(beat.figure);
    if (beat.audio) {
      const audio = element("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = beat.audio;
      for (const event of ["timeupdate", "seeked"]) {
        audio.addEventListener(event, () => figureFor(beat.figure, audio.currentTime));
      }
      article.append(audio);
    }
    if (beat.type === "explore") renderExplore(beat);
    if (beat.type === "mcq") renderQuestion(beat);
    if (beat.type === "explain") article.append(action(copy.next, () => go(beat.next)));
    if (beat.type === "end") article.append(action(copy.restart, restart));
    get("restart").hidden = history.length === 0 || beat.type === "end";
    get("back").hidden = history.length === 0;
    get("help").open = false;
    get("help-text").textContent = beat.hint ?? lesson.tutor.fallback;
    if (focus) heading.focus();
  }

  function restart() {
    history = [];
    state = begin(lesson.start);
    save();
    render(true);
  }

  document.documentElement.lang = lesson.language;
  document.title = lesson.title;
  get("lesson-title").textContent = lesson.title;
  get("restart").textContent = copy.restart;
  get("restart").addEventListener("click", restart);
  get("back").textContent = copy.back;
  get("back").addEventListener("click", () => {
    state = history.pop() ?? state;
    save();
    render(true);
  });
  get("help-label").textContent = copy.help;
  render();
})();
