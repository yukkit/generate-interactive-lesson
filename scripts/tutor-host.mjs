export function attachLessonTutor(frame, { origin, lessonId, language, brief, ask }) {
  if (typeof ask !== "function" || (origin !== "null" && new URL(origin).origin !== origin)) {
    throw new Error("Provide a trusted lesson frame origin and a platform tutor callback");
  }
  const view = frame.ownerDocument.defaultView;
  const expectedLanguage = new Intl.Locale(language).toString();
  let pending;
  function stop() {
    pending?.controller.abort();
    pending = undefined;
  }

  async function receive(event) {
    if (event.source !== frame.contentWindow || event.origin !== origin ||
        event.data?.language !== expectedLanguage || event.data.lessonId !== lessonId ||
        typeof event.data.id !== "string" || event.data.id.length > 80) return;
    const request = event.data;
    if (request.type === "lesson-tutor-cancel" && pending?.id === request.id) stop();
    if (request.type !== "lesson-tutor-request" || pending || typeof request.question !== "string" || !request.question.trim() ||
        request.question.length > 1000 || !request.observation || !Array.isArray(request.refused)) return;
    const source = event.source;
    const controller = new AbortController();
    pending = { id: request.id, controller };
    try {
      const result = await ask({
        lessonId, language: expectedLanguage, brief, question: request.question,
        observation: request.observation, refused: request.refused, signal: controller.signal,
      });
      if (!controller.signal.aborted && pending?.controller === controller) {
        source.postMessage({
          type: "lesson-tutor-response", id: request.id, text: result?.text, commands: result?.commands,
        }, origin === "null" ? "*" : origin);
      }
    } catch {
      if (!controller.signal.aborted && pending?.controller === controller) {
        source.postMessage({ type: "lesson-tutor-response", id: request.id, error: true }, origin === "null" ? "*" : origin);
      }
    } finally {
      if (pending?.controller === controller) pending = undefined;
    }
  }

  view.addEventListener("message", receive);
  frame.addEventListener("load", stop);
  return () => {
    stop();
    frame.removeEventListener("load", stop);
    view.removeEventListener("message", receive);
  };
}
