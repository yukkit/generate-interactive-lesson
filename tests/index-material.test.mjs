import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { indexMaterial } from "../scripts/index-material.mjs";

test("a source index keeps line numbers and code fences across sections", async () => {
  const folder = await mkdtemp(join(tmpdir(), "material-index-"));
  try {
    const file = join(folder, "material.md");
    const lines = ["Notes", "# Linear functions ##", "Compare y=x to y=2*x.", "~~~js", "# source", "~~~", "## C#", "Draw a scale."];
    await writeFile(file, lines.join("\r\n"));
    const index = await indexMaterial(file);
    assert.equal(index.unit, "line");
    assert.deepEqual(index.sections.map(part => [part.from, part.to, part.heading]), [
      [1, 1, ""], [2, 6, "Linear functions"], [7, 8, "C#"],
    ]);
    assert.deepEqual(index.sections.flatMap(part => part.text.split("\n")), lines);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
