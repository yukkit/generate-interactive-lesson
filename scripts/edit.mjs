import { createServer } from "node:http";
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { compileLesson, readCourseAsset } from "./build.mjs";
import { verifyLesson } from "./browser.mjs";
import { validateContent, validatePlan } from "./validate.mjs";

const json = value => JSON.stringify(value, null, 2) + "\n";
const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const asset = name => readFile(new URL("../assets/" + name, import.meta.url), "utf8");
const allowed = { image: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"], html: [".html", ".htm"] };

async function body(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 24 * 1024 * 1024) throw new Error("The edit exceeds the 24 MB request limit");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function requireNewPath(path) {
  try {
    await lstat(path);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  throw new Error("The export destination already exists. Choose a new directory.");
}

export async function openEditor(input, output) {
  const root = await realpath(resolve(input));
  const destination = resolve(output ?? root + "-edited");
  const [plan, original, shell, css, script] = await Promise.all([
    readJson(join(root, "plan.json")), readJson(join(root, "content.json")),
    asset("editor.html"), asset("editor.css"), asset("editor.js"),
  ]);
  const beats = validatePlan(plan);
  validateContent(beats, original, plan);
  const existing = await readCourseAsset(root, "lesson.html").catch(error => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  const publishedCourse = existing?.toString("utf8").match(/<script id="course" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  const tutorOrigin = publishedCourse ? JSON.parse(publishedCourse).tutorOrigin : undefined;
  const page = shell.replace(/<!-- (CSS|SCRIPT|DATA) -->/g, (_, key) => ({
    CSS: css, SCRIPT: script, DATA: JSON.stringify({ plan, content: original }).replaceAll("<", "\\u003c"),
  })[key]);

  async function stage(edits, folder) {
    const content = structuredClone(original);
    for (const [id, changes] of Object.entries(edits.beats ?? {})) {
      if (!Object.hasOwn(content.beats, id)) throw new Error("Unknown lesson step");
      for (const [key, value] of Object.entries(changes)) {
        if (!["title", "text", "hint", "choices", "response", "reflection"].includes(key)) throw new Error("Field is outside the editor");
        if (key === "hint" && value === "") delete content.beats[id].hint;
        else content.beats[id][key] = value;
      }
    }
    const replacements = edits.figures ?? {};
    for (const id of Object.keys(replacements)) {
      if (!Object.hasOwn(content.figures, id)) throw new Error("Unknown figure");
    }
    const save = async (file, data) => {
      const path = join(folder, file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, data);
      return file;
    };
    for (const [id, figure] of Object.entries(content.figures)) {
      const change = replacements[id];
      if (change?.title !== undefined) figure.title = change.title;
      if (figure.kind === "svg") {
        if (change?.upload) throw new Error("The inline drawing does not take a replacement file");
        continue;
      }
      const upload = change?.upload;
      const extension = upload ? extname(upload.name).toLowerCase() : extname(figure.file).toLowerCase();
      if (!allowed[figure.kind].includes(extension)) throw new Error(`Unsupported replacement for ${id}`);
      const data = upload ? Buffer.from(upload.data, "base64") : await readCourseAsset(root, figure.file);
      if (!data.length) throw new Error(`Figure ${id} is empty`);
      figure.file = await save(`figures/${id}${extension}`, data);
    }
    for (const [id, beat] of Object.entries(content.beats)) {
      if (beat.audio) {
        beat.audio = await save(`audio/${id}${extname(beat.audio)}`, await readCourseAsset(root, beat.audio));
      }
    }
    validateContent(beats, content, plan);
    return content;
  }

  let publishing = false;
  let published = false;
  const server = createServer(async (request, response) => {
    const reply = (status, value, type = "application/json; charset=utf-8") => {
      response.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      response.end(typeof value === "string" ? value : JSON.stringify(value));
    };
    const host = `127.0.0.1:${server.address().port}`;
    if (request.headers.host !== host) return reply(403, { error: "Open the editor at its printed local address." });
    try {
      if (request.method === "GET" && request.url === "/") {
        response.setHeader("x-frame-options", "DENY");
        return reply(200, page, "text/html; charset=utf-8");
      }
      if (request.method === "GET" && request.url === "/lesson.html" && published) {
        response.setHeader("content-disposition", "attachment; filename=lesson.html");
        return reply(200, await readFile(join(destination, "lesson.html"), "utf8"), "text/html; charset=utf-8");
      }
      const publish = request.url === "/publish";
      if (request.method !== "POST" || (!publish && request.url !== "/preview")) return reply(404, { error: "Unknown editor route" });
      if (request.headers.origin !== `http://${host}` || request.headers["content-type"] !== "application/json") {
        return reply(403, { error: "Edits must come from the local editor page." });
      }
      if (publish && publishing) return reply(409, { error: "Verification is already running." });
      if (publish) publishing = true;
      let scratch;
      try {
        const edits = await body(request);
        if (!beats.has(edits.beat) || !Object.hasOwn(original.beats, edits.beat)) throw new Error("Choose a visible lesson step");
        if (publish) {
          await requireNewPath(destination);
          await mkdir(dirname(destination), { recursive: true });
        }
        scratch = await mkdtemp(join(publish ? dirname(destination) : tmpdir(), ".lesson-edit-"));
        const content = await stage(edits, scratch);
        if (!publish) {
          const { html } = await compileLesson(plan, content, { root: scratch, audit: true });
          const preview = html.replace("</body>", `<script>window.lessonAudit.enter(${JSON.stringify(edits.beat)})</script></body>`);
          return reply(200, { html: preview });
        }
        const report = await verifyLesson(plan, content, { root: scratch, screenshots: join(scratch, "storyboard") });
        if (report.issues.some(issue => issue.severity === "error")) {
          return reply(422, { error: "Verification found issues", issues: report.issues });
        }
        const { html } = await compileLesson(plan, content, { root: scratch, tutorOrigin });
        report.storyboard = report.storyboard.map(frame => ({ ...frame, path: `storyboard/${basename(frame.path)}` }));
        await Promise.all(Object.entries({
          "plan.json": json(plan), "content.json": json(content), "validation.json": json(report), "lesson.html": html,
        }).map(([name, value]) => writeFile(join(scratch, name), value)));
        await mkdir(destination);
        try {
          await rename(scratch, destination);
        } catch (error) {
          await rmdir(destination).catch(() => {});
          throw error;
        }
        published = true;
        return reply(200, { path: join(destination, "lesson.html"), download: "/lesson.html", issues: report.issues });
      } finally {
        if (scratch) await rm(scratch, { recursive: true, force: true });
        if (publish) publishing = false;
      }
    } catch (error) {
      if (!response.headersSent) reply(400, { error: error.message });
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return { server, url: `http://127.0.0.1:${server.address().port}`, destination };
}

if (import.meta.main) {
  const [source, output] = process.argv.slice(2);
  try {
    if (!source) throw new Error("Usage: node scripts/edit.mjs source-directory [new-output-directory]");
    const { url } = await openEditor(source, output);
    console.log(url);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
