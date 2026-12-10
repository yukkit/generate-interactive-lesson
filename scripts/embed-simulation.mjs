import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";

const [file] = process.argv.slice(2);
if (!file) throw new Error("Usage: node scripts/embed-simulation.mjs lesson.html");
const html = await readFile(file, "utf8");
const marker = /<!-- lesson-simulation(?::\s*([^<>]+?))?\s*-->|<script data-lesson-simulation(?:="([^"]*)")?>[\s\S]*?<\/script>/g;
const matches = [...html.matchAll(marker)];
if (matches.length !== 1) throw new Error("Use exactly one lesson-simulation marker");
const names = [...new Set((matches[0][1] ?? matches[0][2] ?? "").trim().split(/[\s,]+/).filter(Boolean))];
const available = ["plot", "orbit", "steps", "timeline"];
for (const name of names) {
  if (!available.includes(name)) throw new Error(`Unknown simulation component: ${name}`);
}
const helpers = await Promise.all(["simulation", ...names].map(name =>
  readFile(new URL(`../assets/${name}.js`, import.meta.url), "utf8")));
const selection = names.length ? `="${names.join(" ")}"` : "";
const output = html.replace(marker, () => `<script data-lesson-simulation${selection}>\n${helpers.join("\n")}</script>`);
if (output !== html) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, output, { flag: "wx" });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}
