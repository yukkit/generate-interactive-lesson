async function generate({ stage, language, instructions, context, images, previous, failures }) {
  const endpoint = process.env.LESSON_CHAT_URL;
  const model = process.env.LESSON_CHAT_MODEL;
  if (!endpoint || !model) throw new Error("Set LESSON_CHAT_URL and LESSON_CHAT_MODEL for the authorized authoring provider");
  const url = new URL(endpoint);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("LESSON_CHAT_URL must be HTTP(S)");
  const token = process.env.LESSON_CHAT_KEY;
  const content = [
    { type: "text", text: JSON.stringify({ stage, language, context, previous, failures }) },
    ...images.flatMap(({ type, data, ...identity }) => [
      { type: "text", text: JSON.stringify(identity) },
      { type: "image_url", image_url: { url: `data:${type};base64,${data}` } },
    ]),
  ];
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: instructions + " Emit a single JSON object." }, { role: "user", content }],
      response_format: { type: "json_object" },
    }),
  });
  if (!response.ok) throw new Error(`Authoring provider returned HTTP ${response.status}`);
  const result = await response.json();
  const reply = result.choices?.[0]?.message?.content;
  if (typeof reply !== "string") throw new Error("Authoring provider returned no text");
  return JSON.parse(reply);
}

export default { generate };
