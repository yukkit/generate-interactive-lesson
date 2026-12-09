(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const lesson = JSON.parse(get("course").textContent);
  const copy = labelsFor(lesson.language, lesson.labels);

  const stage = get("stage");
  const article = get("beat");
  const intro = get("beat-intro");
  const actions = get("beat-actions");
  const SVG = "http://www.w3.org/2000/svg";
  const CHILD_POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
  const storageKey = `interactive-lesson/${lesson.id}/${lesson.revision}/events`;
  let events = [];
  let session = startSession(lesson);
  let state = session.current;
  let activeFigure;
  let paintFigure;
  let tutorHighlight;
  let visibleFigure;
  let cancelTutor = () => {};

  try {
    const saved = lesson.audit ? null : JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (Array.isArray(saved)) {
      const restored = replayLesson(lesson, saved);
      if (restored) {
        events = saved;
        session = restored;
        state = restored.current;
      }
    }
  } catch {}

  function dispatch(event, renderPage = true) {
    const next = transition(lesson, session, event);
    if (!next) return false;
    if (event.type === "restart") events = [];
    else events.push(event);
    const changesBeat = !["control", "answer"].includes(event.type);
    cancelTutor();
    if (changesBeat) tutorHighlight = undefined;
    session = next;
    state = next.current;
    if (!lesson.audit) {
      try { localStorage.setItem(storageKey, JSON.stringify(events)); } catch {}
    }
    if (renderPage) render(changesBeat);
    return true;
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
    return ({ parts, values, highlight }) => {
      const val = entry => typeof entry === "number" ? entry :
        Number(values[entry.control]) * (entry.scale ?? 1) + (entry.offset ?? 0);
      const visible = new Set(parts);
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
    frame.srcdoc = `<!doctype html><html lang="${lesson.language}"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${CHILD_POLICY}">${figure.html}`;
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
    visibleFigure = undefined;
    if (paintFigure) {
      const cues = (lesson.beats[state.id].cues ?? []).filter(item => item.at <= time);
      const cue = cues.reduce((result, item) => ({
        ...result, ...item, layers: { ...result.layers, ...item.layers },
      }), {});
      const rendered = figurePose(lesson.figures[pose.id], pose, state.values, cue);
      visibleFigure = rendered;
      if (tutorHighlight) rendered.highlight = tutorHighlight.filter(id => rendered.parts.includes(id));
      paintFigure(rendered);
    }
  }

  function renderExplore(beat) {
    const next = action(copy.next, () => dispatch({ type: "advance" }));
    const status = element("p", "", "goal");
    status.setAttribute("role", "status");
    function updateGate() {
      next.disabled = !atGoal(beat, state);
      const message = next.disabled ? copy.waiting : copy.ready;
      if (status.textContent !== message) status.textContent = message;
      status.classList.toggle("reached", !next.disabled);
    }
    for (const control of beat.controls) {
      const row = element("div", undefined, "control");
      const label = element("label", control.label);
      const input = element(control.type === "select" ? "select" : "input");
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
        const format = new Intl.NumberFormat(lesson.language, { maximumSignificantDigits: 15, useGrouping: false });
        const updateLabel = () => {
          value.textContent = `${format.format(input.valueAsNumber)}${control.unit ? " " + control.unit : ""}`;
          input.setAttribute("aria-valuetext", value.textContent);
        };
        input.addEventListener("input", updateLabel);
        updateLabel();
        row.append(label, value, input);
      } else if (control.type === "toggle") {
        input.type = "checkbox";
        input.checked = state.values[control.id];
        row.append(input, " ", label);
      } else {
        if (control.type === "text") {
          input.type = "text";
          input.maxLength = control.maxLength ?? 200;
        } else {
          for (const choice of control.options) {
            const option = element("option", choice.label);
            option.value = choice.value;
            input.append(option);
          }
        }
        input.value = state.values[control.id];
        row.append(label, input);
      }
      input.addEventListener("input", () => {
        const value = control.type === "range" ? input.valueAsNumber :
          control.type === "toggle" ? input.checked : input.value;
        dispatch({ type: "control", control: control.id, value }, false);
        figureFor(beat.figure, article.querySelector("audio")?.currentTime ?? 0);
        updateGate();
      });
      actions.append(row);
    }
    if (beat.goal) actions.append(status);
    actions.append(next);
    updateGate();
  }

  function renderQuestion(beat) {
    const choices = element("div", undefined, "choices");
    const result = element("div");
    const buttons = beat.choices.map((choice, index) => {
      const button = action(choice.label, () => {
        if (dispatch({ type: "answer", index }, false)) showAnswer()?.focus();
      }, "choice");
      choices.append(button);
      return button;
    });

    function showAnswer() {
      buttons.forEach((button, index) => {
        button.setAttribute("aria-pressed", String(state.answer === index));
        button.disabled = state.answer !== null;
      });
      if (state.answer === null) return undefined;
      const choice = beat.choices[state.answer];
      const feedback = element("p", undefined, choice.correct ? "feedback correct" : "feedback");
      feedback.tabIndex = -1;
      feedback.append(element("strong", choice.correct ? copy.right : copy.wrong), document.createElement("br"), choice.feedback);
      result.replaceChildren(feedback, action(choice.correct ? copy.next : copy.retry, () => dispatch({ type: "advance" })));
      return feedback;
    }

    actions.append(choices, result);
    showAnswer();
  }

  function render(focus = false) {
    const beat = lesson.beats[state.id];
    article.dataset.beatId = beat.id;
    const attempt = session.history.findLast(snapshot => snapshot.answer !== null);
    const remediate = Boolean(attempt && !["mcq", "end"].includes(beat.type) &&
      !lesson.beats[attempt.id].choices[attempt.answer].correct);
    const returning = remediate && beat.type === "explain" && beat.next === attempt.id;
    const phase = get("phase");
    phase.textContent = copy[remediate ? "remediate" : { explain: "observe", explore: "explore", mcq: "checkpoint", end: "recap" }[beat.type]] ?? "";
    phase.hidden = !phase.textContent;
    const heading = element("h2", beat.title);
    heading.tabIndex = -1;
    intro.replaceChildren(heading, element("p", beat.text));
    if ((beat.id === lesson.start || beat.type === "end") && copy.objectives && lesson.objectives?.length) {
      const purpose = element("div", undefined, "lesson-objectives");
      const list = element("ul");
      lesson.objectives.forEach(objective => list.append(element("li", objective)));
      purpose.append(element("strong", copy.objectives), list);
      intro.append(purpose);
    }
    actions.replaceChildren();
    figureFor(beat.figure);
    if (beat.audio) {
      const audio = element("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = beat.audio;
      for (const event of ["timeupdate", "seeked"]) {
        audio.addEventListener(event, () => {
          if (audio.isConnected) figureFor(beat.figure, audio.currentTime);
        });
      }
      if (beat.autoAdvance === "audio") audio.addEventListener("ended", () => {
        if (audio.isConnected) dispatch({ type: "advance" });
      });
      actions.append(audio);
    }
    if (beat.type === "explore") renderExplore(beat);
    if (beat.type === "mcq") renderQuestion(beat);
    if (beat.type === "explain") actions.append(action(returning ? copy.returnToQuestion ?? copy.next : copy.next, () => dispatch({ type: "advance" })));
    if (beat.type === "end") actions.append(action(copy.restart, restart));
    get("restart").hidden = session.history.length === 0 || beat.type === "end";
    get("back").hidden = session.history.length === 0;
    get("help").open = false;
    get("help-text").textContent = beat.hint ?? lesson.tutor.fallback;
    if (focus) heading.focus();
  }

  function restart() {
    dispatch({ type: "restart" });
  }

  function observation() {
    return {
      beatId: state.id,
      values: state.values,
      skills: state.skills,
      misconceptions: state.misconceptions,
      answer: state.answer,
      visibleParts: visibleFigure?.parts ?? [],
      visited: [...new Set(session.history.map(item => item.id))],
    };
  }

  function applyTutor(command, response) {
    const beat = lesson.beats[state.id];
    switch (command?.type) {
      case "set-control": {
        const control = beat.controls?.find(item => item.id === command.control);
        if (!controlAccepts(control, command.value) ||
            (control.type === "range" && !Number.isFinite(command.value))) return "control-value-unavailable";
        const input = get("control-" + control.id);
        if (control.type === "toggle") input.checked = command.value;
        else input.value = command.value;
        input.dispatchEvent(new Event("input"));
        return null;
      }
      case "revisit":
        return dispatch({ type: "revisit", beat: command.beat }) ? null : "beat-not-visited";
      case "focus":
      case "annotate": {
        if (!Array.isArray(command.parts) || !command.parts.every(id => observation().visibleParts.includes(id))) return "part-not-visible";
        if (command.type === "annotate" && (typeof command.text !== "string" || command.text.length > 1000)) return "invalid-annotation";
        tutorHighlight = command.parts;
        figureFor(beat.figure, article.querySelector("audio")?.currentTime ?? 0);
        if (command.type === "annotate") response.append(element("span", " " + command.text));
        return null;
      }
      case "explain": {
        if (typeof command.title !== "string" || command.title.length > 200 ||
            typeof command.text !== "string" || command.text.length > 4000) return "invalid-explanation";
        const extra = element("span", undefined, "tutor-explanation");
        extra.append(element("strong", command.title), element("span", command.text));
        response.append(extra);
        return null;
      }
      default: return "unsupported-command";
    }
  }

  cancelTutor = mountTutor({ lesson, labels: copy, observation, apply: applyTutor });
  if (lesson.audit) {
    window.lessonAudit = {
      enter(id) {
        session = { current: enterBeat(lesson, id), history: [] };
        state = session.current;
        events = [];
        render();
      },
      event: dispatch,
      cue(at) { figureFor(lesson.beats[state.id].figure, at); },
      pose(overrides) {
        const pose = lesson.beats[state.id].figure;
        figureFor({ ...pose, ...overrides, values: { ...pose.values, ...overrides.values } });
      },
      snapshot: () => ({ state, events }),
    };
  }

  document.documentElement.lang = lesson.language;
  const locale = new Intl.Locale(lesson.language);
  document.documentElement.dir = locale.getTextInfo?.().direction ?? locale.textInfo?.direction ?? "ltr";
  document.title = lesson.title;
  get("lesson-title").textContent = lesson.title;
  get("restart").textContent = copy.restart;
  get("restart").addEventListener("click", restart);
  get("back").textContent = copy.back;
  get("back").addEventListener("click", () => dispatch({ type: "back" }));
  get("help-label").textContent = copy.help;
  render();
})();
