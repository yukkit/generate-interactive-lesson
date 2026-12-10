export const TUTOR_PROTOCOL = "lesson-tutor/1";
export const TUTOR_COMMANDS = {
  noop: [],
  speak: ["text"],
  explain: ["title", "text"],
  focus: ["parts"],
  annotate: ["parts", "text"],
  "set-control": ["control", "value"],
  revisit: ["beat"],
  jump: ["beat"],
  "add-beat": ["after", "id", "title", "text"],
  "patch-beat": ["beat", "patch"],
  "set-next": ["beat", "next"],
};
const text = { type: "string" };
const field = {
  value: { type: ["number", "boolean", "string"] },
  parts: { type: "array", items: text },
  patch: {
    type: "object", additionalProperties: false,
    properties: { title: text, text, hint: text }, minProperties: 1,
  },
};
export const TUTOR_RESPONSE_SCHEMA = {
  type: "object", required: ["text"], additionalProperties: false,
  properties: {
    text: { type: "string", maxLength: 6000 },
    commands: {
      type: "array", maxItems: 8, items: { oneOf: Object.entries(TUTOR_COMMANDS).map(([type, keys]) => ({
        type: "object", additionalProperties: false, required: ["type", ...keys],
        properties: { type: { const: type }, ...Object.fromEntries(keys.map(key => [key, field[key] ?? text])) },
      })) },
    },
  },
};

export function createHttpTutorAgent(endpoint, { fetchImpl = fetch, headers } = {}) {
  return async ({ signal, ...request }) => {
    const requestHeaders = new Headers(headers);
    requestHeaders.set("content-type", "application/json");
    const response = await fetchImpl(endpoint, {
      method: "POST", credentials: "same-origin", headers: requestHeaders, signal, body: JSON.stringify(request),
    });
    if (!response.ok) throw new Error(`Tutor agent returned HTTP ${response.status}`);
    return response.json();
  };
}
