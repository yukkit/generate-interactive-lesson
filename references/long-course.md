# Author a course from longer material

Use a source index and an outline when a broad teaching scope makes coverage hard to track. Keep a continuous experiment or investigation in one HTML activity so learners can use results and settings from earlier steps.

## Index the source and outline the course

For searchable PDFs, Markdown, and text, create a source index with PDF page numbers or text line ranges. The PDF path requires Poppler. For scanned pages, figures, and equations, open the actual pages and use OCR where useful. Identify the relevant pages in the original file even when supplying extracted text. Use equivalent source locators for other document formats.

```sh
node scripts/index-material.mjs source.pdf notes.md > source-index.json
```

Group passages by what learners need to understand or do. In the outline, give each chapter an objective, the source passages it uses, and the activity or evidence that prepares learners for the next chapter. Record recurring terminology, notation, and units. When co-designing, confirm one decision at a time, such as which relationship students should discover first.

## Draft and review chapters

Set the [visual direction](../SKILL.md#design-the-layout-and-visual-style) before drafting. Carry forward the same cues where they help learners follow the course. Let each chapter's activity determine its layout.

In each chapter, read the assigned source passages and [review the authored content and interaction](../SKILL.md#review-and-verify). Check whether students can use the evidence to complete the next task. In the single-file export, run the full course in a browser and verify the chapter transitions. Check that answers, selections, and apparatus readings reach later activities where they are needed.
