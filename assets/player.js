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
  let beats = lesson.beats;
  let activeFigure;
  let paintFigure;
  let figureEpoch = 0;
  let refreshGate;
  let visibleFigure;
  let cancelTutor = () => {};
  let showCaptions = true;
  let playbackRate = 1;
  const controlWidgets = new Map();

  try {
    const saved = lesson.audit ? null : JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (Array.isArray(saved)) {
      const restored = replayLesson(lesson, saved);
      if (restored) {
        events = saved;
        session = restored;
        state = restored.current;
        beats = activeCourse(lesson, restored).beats;
      }
    }
  } catch {}

  function dispatch(event, renderPage = true) {
    const next = transition(lesson, session, event);
    if (!next) return false;
    const changesBeat = !["control", "answer"].includes(event.type);
    commit(event, next, changesBeat);
    if (renderPage) render(changesBeat);
    return true;
  }

  function commit(event, next, changesBeat) {
    if (event.type === "restart") events = [];
    else events.push(event);
    cancelTutor();
    if (changesBeat) figureEpoch++;
    session = next;
    state = next.current;
    beats = activeCourse(lesson, session).beats;
    if (!lesson.audit) {
      try { localStorage.setItem(storageKey, JSON.stringify(events)); } catch {}
    }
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
      const interactive = beats[state.id].controls?.filter(control => control.gesture).map(control => control.id) ?? [];
      current = { type: "lesson-figure-state", epoch: figureEpoch, interactive, ...pose };
      if (ready) send();
    };
  }

  function updateControl(id, value) {
    if (!dispatch({ type: "control", control: id, value }, false)) return false;
    figureFor(beats[state.id].figure, article.querySelector("audio")?.currentTime ?? 0);
    refreshGate?.();
    return true;
  }

  window.addEventListener("message", event => {
    if (event.origin !== "null" || event.source !== stage.querySelector("iframe")?.contentWindow) return;
    const input = event.data;
    if (input?.type !== "lesson-figure-control" || input.epoch !== figureEpoch || typeof input.control !== "string") return;
    const control = beats[state.id].controls?.find(item => item.gesture && item.id === input.control);
    if (!control || state.values[control.id] === input.value) return;
    updateControl(control.id, input.value);
  });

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
      const cue = cueAt(beats[state.id], time);
      const rendered = figurePose(lesson.figures[pose.id], pose, state.values, cue);
      visibleFigure = rendered;
      if (session.focus) rendered.highlight = session.focus.filter(id => rendered.parts.includes(id));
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
    refreshGate = updateGate;
    for (const control of beat.controls) {
      if (control.gesture) continue;
      const row = element("div", undefined, "control");
      const label = element("label", control.label);
      const input = element(control.type === "select" ? "select" : "input");
      const id = `control-${control.id}`;
      label.htmlFor = id;
      input.id = id;
      let updateLabel;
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
        updateLabel = () => {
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
        updateControl(control.id, value);
      });
      controlWidgets.set(control.id, { input, updateLabel });
      actions.append(row);
    }
    if (beat.goal) actions.append(status);
    actions.append(next);
    updateGate();
  }

  function renderQuestion(beat) {
    const reflection = beat.type === "reflect";
    const result = element("div");
    const choices = element("div", undefined, "choices");
    const buttons = (beat.choices ?? []).map((choice, index) =>
      action(choice.label, () => submit({ index }), "choice"));
    let input, send;
    function showAnswer() {
      buttons.forEach((button, index) => {
        button.setAttribute("aria-pressed", String(state.answer === index));
        button.disabled = state.answer !== null;
      });
      if (state.answer === null) return undefined;
      if (input) {
        input.value = state.answer;
        input.readOnly = true;
        send.disabled = true;
      }
      const choice = reflection ? null : answerOutcome(beat, state.answer);
      const feedback = element("p", undefined, choice?.correct ? "feedback correct" : "feedback");
      feedback.tabIndex = -1;
      if (choice) {
        feedback.append(element("strong", choice.correct ? copy.right : copy.wrong), document.createElement("br"), choice.feedback);
      } else {
        feedback.textContent = beat.reflection.review;
      }
      result.replaceChildren(feedback, action(choice && !choice.correct ? copy.retry : copy.next, () => dispatch({ type: "advance" })));
      return feedback;
    }
    function submit(answer) {
      if (dispatch({ type: "answer", ...answer }, false)) showAnswer()?.focus();
    }

    if (beat.type === "free-response" || reflection) {
      const form = element("form", undefined, "control written-answer");
      const label = element("label", (beat.response ?? beat.reflection).label);
      input = element(reflection ? "textarea" : "input");
      input.id = "written-answer";
      if (reflection) input.rows = 4;
      else input.type = "text";
      input.maxLength = reflection ? REFLECTION_LIMIT : RESPONSE_LIMIT;
      input.required = true;
      if (beat.response?.between) input.inputMode = "decimal";
      label.htmlFor = input.id;
      send = element("button", copy.submitAnswer ?? copy.next, "primary");
      send.type = "submit";
      form.addEventListener("submit", event => {
        event.preventDefault();
        submit({ value: input.value });
      });
      form.append(label, input, send);
      choices.append(form);
    } else {
      choices.append(...buttons);
    }
    actions.append(choices, result);
    showAnswer();
  }

  function render(focus = false) {
    const beat = beats[state.id];
    article.dataset.beatId = beat.id;
    article.toggleAttribute("data-one-screen", beat.oneScreen === true);
    article.classList.toggle("wide-visual", beat.layout === "wide" && Boolean(beat.figure));
    const attempt = session.history.findLast(snapshot => snapshot.answer !== null && isQuestion(beats[snapshot.id]));
    const remediate = Boolean(attempt && !isQuestion(beat) && beat.type !== "end" &&
      !answerOutcome(beats[attempt.id], attempt.answer).correct);
    const returning = remediate && beat.type === "explain" && beat.next === attempt.id;
    const phase = get("phase");
    phase.textContent = copy[remediate ? "remediate" : isQuestion(beat) || beat.type === "reflect" ? "checkpoint" :
      { explain: "observe", explore: "explore", end: "recap" }[beat.type]] ?? "";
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
    controlWidgets.clear();
    refreshGate = undefined;
    figureFor(beat.figure);
    if (beat.audio) {
      const audio = element("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = beat.audio;
      audio.playbackRate = playbackRate;
      const bar = element("div", undefined, "narration-settings");
      const speed = element("select");
      speed.setAttribute("aria-label", copy.speed ?? "×");
      for (const rate of [.75, 1, 1.25, 1.5, 2]) speed.add(new Option(rate + "×", rate));
      speed.value = playbackRate;
      speed.addEventListener("change", () => { playbackRate = audio.playbackRate = Number(speed.value); });
      bar.append(speed);
      const caption = element("p", undefined, "narration-caption");
      const toggleCaption = action(copy.captions ?? "CC", () => {
        showCaptions = !showCaptions;
        toggleCaption.setAttribute("aria-pressed", String(showCaptions));
        updateNarration();
      }, "subtle");
      function updateNarration() {
        if (!audio.isConnected) return;
        const time = audio.currentTime;
        figureFor(beat.figure, time);
        const line = beat.captions?.find(item => item.start <= time && time < item.end)?.text ??
          (beat.captions ? "" : beat.narration ?? "");
        if (caption.textContent !== line) caption.textContent = line;
        caption.hidden = !line || !showCaptions;
      }
      if (beat.captions || beat.narration) {
        toggleCaption.setAttribute("aria-pressed", String(showCaptions));
        bar.append(toggleCaption);
      }
      for (const event of ["timeupdate", "seeked"]) {
        audio.addEventListener(event, updateNarration);
      }
      if (beat.autoAdvance === "audio") audio.addEventListener("ended", () => {
        if (audio.isConnected) dispatch({ type: "advance" });
      });
      actions.append(audio, bar, caption);
      updateNarration();
    }
    if (beat.type === "explore") renderExplore(beat);
    if (isQuestion(beat) || beat.type === "reflect") renderQuestion(beat);
    if (beat.type === "explain") actions.append(action(returning ? copy.returnToQuestion ?? copy.next : copy.next, () => dispatch({ type: "advance" })));
    if (beat.type === "end") actions.append(action(copy.restart, restart));
    get("restart").hidden = session.history.length === 0 || beat.type === "end";
    get("back").hidden = session.history.length === 0;
    get("help").open = false;
    get("help-text").textContent = beat.hint ?? lesson.tutor.fallback;
    if (focus) {
      heading.focus({ preventScroll: beat.oneScreen === true });
      if (beat.oneScreen) window.scrollTo(0, 0);
    }
  }

  function restart() {
    dispatch({ type: "restart" });
  }

  function observation() {
    const beat = beats[state.id];
    return {
      beatId: state.id,
      title: beat.title,
      values: state.values,
      controls: (beat.controls ?? []).map(({ gesture, ...control }) => control),
      skills: state.skills,
      misconceptions: state.misconceptions,
      answer: state.answer,
      visibleParts: visibleFigure?.parts ?? [],
      visited: [...new Set(session.history.map(item => item.id))],
      beats: Object.values(beats).filter(item => item.type !== "branch")
        .map(({ id, title, type, next }) => ({ id, title, type, next })),
    };
  }

  function applyTutor(commands) {
    if (!commands.length) return {};
    const at = article.querySelector("audio")?.currentTime ?? 0;
    const event = { type: "tutor", commands, at };
    const turn = applyTutorTurn(lesson, session, event);
    if (!turn.session) return turn;
    commit(event, turn.session, turn.navigated);
    if (turn.navigated || turn.edited) {
      render(turn.navigated);
    } else {
      for (const control of beats[state.id].controls ?? []) {
        const widget = controlWidgets.get(control.id);
        if (!widget) continue;
        const { input, updateLabel } = widget;
        if (control.type === "toggle") input.checked = state.values[control.id];
        else input.value = state.values[control.id];
        updateLabel?.();
      }
      refreshGate?.();
      figureFor(beats[state.id].figure, at);
    }
    return turn;
  }

  cancelTutor = mountTutor({ lesson, labels: copy, observation, apply: applyTutor });
  if (lesson.audit) {
    window.lessonAudit = {
      enter(id, entryEvents) {
        figureEpoch++;
        session = entryEvents ? replayLesson(lesson, entryEvents) : { current: enterBeat(lesson, id), history: [] };
        if (session?.current.id !== id) throw new Error(`Audit route does not enter beat ${id}`);
        state = session.current;
        beats = lesson.beats;
        events = entryEvents ?? [];
        render();
      },
      event: dispatch,
      cue(at) { figureFor(beats[state.id].figure, at); },
      pose(overrides) {
        const pose = beats[state.id].figure;
        figureFor({ ...pose, ...overrides, values: { ...pose.values, ...overrides.values } });
      },
      snapshot: () => ({ state, events, figureEpoch }),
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
