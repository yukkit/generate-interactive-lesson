function mountTutor({ lesson, labels, observation, apply }) {
  if (!lesson.tutorOrigin || window.parent === window) return () => {};
  const panel = document.getElementById("live-tutor");
  const question = panel.querySelector("input");
  const send = panel.querySelector("button");
  const response = panel.querySelector("[role=status]");
  const heading = panel.querySelector("summary");
  let pending;
  let refused = [];
  panel.hidden = false;
  heading.textContent = labels.ask;
  question.setAttribute("aria-label", labels.ask);
  send.textContent = labels.send;

  function finish(cancel = false) {
    if (pending) {
      clearTimeout(pending.timeout);
      if (cancel) window.parent.postMessage({
        type: "lesson-tutor-cancel", id: pending.id, language: lesson.language, lessonId: lesson.id,
      }, lesson.tutorOrigin);
    }
    pending = undefined;
    send.disabled = false;
  }

  function submitQuestion() {
    if (pending || !question.value.trim()) return;
    const id = globalThis.crypto?.randomUUID?.() ?? String(Math.random());
    const prompt = question.value.trim();
    question.value = "";
    send.disabled = true;
    response.textContent = labels.busy;
    pending = {
      id,
      timeout: setTimeout(() => {
        finish(true);
        response.textContent = labels.unavailable;
      }, 20000),
    };
    window.parent.postMessage({
      type: "lesson-tutor-request",
      protocol: TUTOR_PROTOCOL,
      id,
      language: lesson.language,
      lessonId: lesson.id,
      question: prompt,
      observation: observation(),
      refused,
    }, lesson.tutorOrigin);
  }
  send.addEventListener("click", submitQuestion);
  question.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) submitQuestion();
  });

  window.addEventListener("message", event => {
    if (event.source !== window.parent || event.origin !== lesson.tutorOrigin ||
        event.data?.type !== "lesson-tutor-response" || !pending || event.data.id !== pending.id) return;
    const { text, commands, error } = event.data;
    finish();
    if (error || typeof text !== "string" || text.length > 6000 ||
        (commands !== undefined && (!Array.isArray(commands) || commands.length > 8))) {
      response.textContent = labels.unavailable;
      return;
    }
    const turn = apply(commands ?? []);
    refused = turn.refusal ? [turn.refusal] : [];
    response.textContent = turn.refusal ? labels.actionRefused ?? labels.unavailable : text;
    for (const message of turn.messages ?? []) {
      const line = document.createElement("span");
      line.className = "tutor-explanation";
      if (message.title) {
        const title = document.createElement("strong");
        title.textContent = message.title;
        line.append(title, " ");
      }
      line.append(message.text);
      response.append(line);
    }
  });

  return () => {
    if (pending) {
      finish(true);
      response.textContent = "";
    }
  };
}
