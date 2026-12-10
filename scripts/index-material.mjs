import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

function indexLines(text, markdown) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  const sections = [];
  let first = 0;
  let heading = "";
  let fence = null;
  function add(end) {
    if (end > first) sections.push({ from: first + 1, to: end, heading, text: lines.slice(first, end).join("\n") });
    first = end;
  }
  for (const [index, line] of lines.entries()) {
    const marker = markdown && /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      const [, run, rest] = marker;
      if (!fence) fence = run;
      else if (run[0] === fence[0] && run.length >= fence.length && rest.trim() === "") fence = null;
    }
    const next = markdown && !fence && /^ {0,3}#{1,6}\s+(.+)$/.exec(line);
    if (next) {
      add(index);
      heading = next[1].replace(/[\t ]+#+[\t ]*$/, "").trim();
    } else if (index - first >= 160) add(index);
  }
  add(lines.length);
  return sections;
}

export async function indexMaterial(file) {
  const type = extname(file).toLowerCase();
  if (type === ".pdf") {
    let text;
    try {
      const { stdout } = await run("pdftotext", ["-layout", "-enc", "UTF-8", "--", file, "-"], {
        encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
      });
      text = stdout;
    } catch (error) {
      if (error.code === "ENOENT") throw new Error("PDF indexing requires Poppler's pdftotext");
      throw error;
    }
    const pages = text.split("\f");
    if (pages.at(-1) === "") pages.pop();
    const sections = pages.map((page, index) => ({ from: index + 1, to: index + 1, text: page.trim() }));
    return { file, unit: "page", sections };
  }
  if (![".md", ".markdown", ".txt"].includes(type)) throw new Error(`Unsupported source format: ${file}`);
  return { file, unit: "line", sections: indexLines(await readFile(file, "utf8"), type !== ".txt") };
}

if (import.meta.main) {
  const files = process.argv.slice(2);
  try {
    if (!files.length) throw new Error("Usage: node scripts/index-material.mjs source.pdf [notes.md ...]");
    const indexed = [];
    for (const file of files) indexed.push(await indexMaterial(file));
    console.log(JSON.stringify(indexed, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
