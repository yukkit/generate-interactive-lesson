# Author a course from longer material

Use the source index and outline when a broad teaching scope makes coverage hard to track. The chapter tools are useful when sections can be authored and reviewed independently. For a continuous experience that depends on learner work or apparatus state across steps, keep those steps in one HTML activity. It can be a standalone lesson or a single beat within the [structured player](authoring.md#plan). Keep the source index as a reference and match the teaching scope to the request.

## Index the source and outline the course

For searchable PDFs, Markdown, and text, create a source index with PDF page numbers or text line ranges. The PDF path requires Poppler. For scanned pages, figures, and equations, open the actual pages and use OCR where useful. Identify the relevant pages in the original file even when supplying the extracted text to the Agent. Other formats can be read with the available document tools and given the same source locators.

```sh
node scripts/index-material.mjs source.pdf notes.md > source-index.json
```

Group the relevant passages by what learners need to understand or do. Keep a short course outline before writing the scenes. For co-design, confirm one decision at a time, such as which relationship students should discover first. For direct delivery, resolve those decisions within the Agent session.

When using the chapter tools, save the outline as `course.json` in the course folder. Give each source unit a stable id, a source and a locator that lets a writer or reviewer find the material again. Include the main concept or evidence in `topic`. Assign each selected source unit to its primary chapter. Use `terms` for recurring names, notation, and unit conventions. A chapter may refer back to a concept already introduced elsewhere.

```json
{
  "version": 1,
  "id": "induction",
  "title": "理解电磁感应",
  "summary": "从磁通变化解释电压表读数。",
  "language": "zh-Hans",
  "tutor": { "brief": "用磁通变化解释感应电动势。", "fallback": "比较两个时刻的磁通。" },
  "terms": { "magnetic-flux": "磁通量 Φ，单位 Wb" },
  "sourceUnits": [
    { "id": "flux", "source": "教材.pdf", "location": "PDF 第 21–22 页", "topic": "磁通量和面积的关系" },
    { "id": "faraday", "source": "教材.pdf", "location": "PDF 第 23–25 页", "topic": "磁通变化率与感应电动势" }
  ],
  "chapters": [
    { "id": "flux", "title": "先看磁通量", "objective": "比较线圈换角度前后的磁通量。", "sourceUnitIds": ["flux"] },
    { "id": "emf", "title": "磁通为什么会发电", "objective": "用磁通变化率解释读数和快慢对照。", "sourceUnitIds": ["faraday"] }
  ]
}
```

## Draft and review chapters

After outlining the learning flow, set the [course's visual direction](../SKILL.md#design-the-layout-and-visual-style) before drafting chapters. Reuse visual cues where continuity helps and let the activity determine each chapter's layout.

Write each chapter in `chapters/<id>/plan.json` and `chapters/<id>/content.json` using the [structured authoring format](authoring.md). Match the outline id, language, and assigned source-unit ids in the plan. In content, resolve figure and audio file paths relative to the **course folder**, so chapters can share assets. Set common player `labels` in the outline when customizing them or using a language beyond the built-in locales. Each chapter can have its own beats, interactions, questions, remediation routes, and study-help fallback.

Use the source index to read only the relevant passages while writing a chapter. Follow [the review sequence](../SKILL.md#review-and-verify) for each chapter. Review its plan, authored content, and figure code before running the browser preview. Use the [simulation components](simulation.md#reusable-interactions) inside custom HTML figures when useful.

```sh
node scripts/course.mjs status path/to/course
node scripts/course.mjs review path/to/course flux
node scripts/course.mjs build path/to/course course.html storyboard/
```

`status` shows pending, draft, verified, changed, failed, or invalid chapters from the files on disk. `review` saves a preview, storyboard, and report for that chapter under `.course-review/`. Editing a chapter's plan, text, or referenced figure changes its reviewed revision. Review that chapter again and keep the reports for chapters with matching inputs. Updates to the verifier also require a fresh review. Review source accuracy and whether the exercises prepare learners for the next chapter.

`build` connects each chapter's conclusion to the next chapter, checks the full learner route, and writes one offline HTML after verification. A failed build preserves the last export. Chapter-local branches stay intact. Use a single structured plan if the learner's choices need to branch across chapters.

The same source index and outline can guide a native HTML lesson. Open the full export and verify the chapter transitions in a browser.
