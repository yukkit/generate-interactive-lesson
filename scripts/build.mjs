import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { assemble } from "./lesson.ts";
import { validateContent, validatePlan } from "./validate.mjs";

const media = {
  image: { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" },
  audio: { ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4" },
};

const localAsset = name => readFile(new URL("../assets/" + name, import.meta.url), "utf8");
const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const scriptJson = value => JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");

async function readCourseAsset(root, path, output) {
  if (isAbsolute(path)) throw new Error(`Course asset must use a relative path: ${path}`);
  const source = await realpath(resolve(root, path));
  const local = relative(root, source);
  if (!local || local === ".." || local.startsWith(".." + sep) || isAbsolute(local)) {
    throw new Error(`Course asset must stay within the content directory: ${path}`);
  }
  if (source === output) throw new Error(`Output would overwrite a course asset: ${path}`);
  return readFile(source);
}

async function embedMedia(root, file, kind, output) {
  const ext = extname(file).toLowerCase();
  if (!Object.hasOwn(media[kind], ext)) throw new Error(`Unsupported ${kind} format: ${file}`);
  return `data:${media[kind][ext]};base64,${(await readCourseAsset(root, file, output)).toString("base64")}`;
}

async function build(planPath, contentPath, output) {
  if (extname(output).toLowerCase() !== ".html") throw new Error("Choose an .html path for the standalone lesson");
  const [planFile, contentFile, previousOutput] = await Promise.all([
    realpath(planPath),
    realpath(contentPath),
    realpath(output).catch(error => {
      if (error.code !== "ENOENT") throw error;
    }),
  ]);
  if ([planFile, contentFile].includes(previousOutput)) throw new Error("Output would overwrite a course input");
  const [plan, content, root, shell, style, player] = await Promise.all([
    readJson(planPath),
    readJson(contentPath),
    realpath(dirname(resolve(contentPath))),
    localAsset("player.html"),
    localAsset("player.css"),
    localAsset("player.js"),
  ]);
  validateContent(validatePlan(plan), content);
  const course = assemble(plan, content);
  for (const figure of Object.values(course.figures)) {
    if (figure.kind === "image") figure.src = await embedMedia(root, figure.file, "image", previousOutput);
    if (figure.kind === "html") {
      if (![".html", ".htm"].includes(extname(figure.file).toLowerCase())) {
        throw new Error(`Expected an HTML figure: ${figure.file}`);
      }
      figure.html = (await readCourseAsset(root, figure.file, previousOutput)).toString("utf8");
    }
    delete figure.file;
  }
  for (const beat of Object.values(course.beats)) {
    if (beat.audio) beat.audio = await embedMedia(root, beat.audio, "audio", previousOutput);
  }
  const revision = createHash("sha256").update(JSON.stringify(course)).digest("hex").slice(0, 20);
  const replacements = {
    CSS: style,
    DATA: scriptJson({ ...course, revision }),
    PLAYER: player,
  };
  const html = shell.replace(/<!-- (CSS|DATA|PLAYER) -->/g, (_, key) => replacements[key]);
  await mkdir(dirname(resolve(output)), { recursive: true });
  const temporary = `${output}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, html, { flag: "wx" });
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}

const [mode, ...args] = process.argv.slice(2);
try {
  if (mode === "plan" && args.length === 1) {
    validatePlan(await readJson(args[0]));
    console.log("Plan passed.");
  } else if (mode === "build" && args.length === 3) {
    await build(...args);
    console.log(`Built ${args[2]}`);
  } else {
    throw new Error("Usage: node scripts/build.mjs plan plan.json | build plan.json content.json output.html");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
