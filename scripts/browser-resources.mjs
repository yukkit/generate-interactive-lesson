export function isOfflineResourceError(message) {
  const text = message.text();
  return message.type() === "error" && (
    text.startsWith("Not allowed to load local resource:") ||
    text.includes("violates the following Content Security Policy directive") ||
    text === "Failed to load resource: net::ERR_INVALID_URL"
  );
}

export function watchOfflineResources(page, entry, report) {
  const context = page.context();
  context.on("request", request => {
    const url = request.url();
    const sameFile = url.startsWith("file:") && url.split(/[?#]/u, 1)[0] === entry;
    if (!sameFile && !/^(data:|blob:|about:)/u.test(url)) report(`External resource: ${url}`);
  });
  context.on("console", message => {
    if (isOfflineResourceError(message)) report(message.text());
  });
}
