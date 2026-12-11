# Lesson comparison

The authoring workflow and comparison method draw on [LessonWorld](https://lessonworld.fly.dev/#how) and its [paper and appendices](https://lessonworld.fly.dev/paper.pdf). The local comparison tools and interaction helpers are independent implementations.

Exercise the gestures, readings, and learner routes in the browser. Use blind comparison with the same teaching material to judge how well two lessons support the intended learning. Browser results and teaching ratings answer different questions.

## Evaluate new candidates

Create a pair file such as `pair.json` with an identifier, task domain, kind (`figure` or `lesson`), source prompt or evidence, and two candidates.

```json
{
  "id":"compare-p7",
  "kind":"figure",
  "domain":"math",
  "source":{"objective":"Explain the magnitude and direction of a cross product."},
  "candidates":[
    {"id":"system-one","artifact":"one.html"},
    {"id":"system-two","artifact":"two.html"}
  ]
}
```

```sh
node scripts/pairwise.mjs review pair.json review.html
node scripts/pairwise.mjs judge pair.json /path/to/authorized-judge.mjs judgment.json
node scripts/pairwise.mjs rank judgment.json second-judgment.json
```

The human comparison page loads both local standalone candidate HTML files under anonymous labels. The exported JSON retains candidate assignment and preference. Lesson comparisons additionally collect six 1–10 ratings. An automated adapter exports `{evaluator, judge, aggregate}`; its callbacks return `{winner, confidence, explanation}`, with a stable A/B assignment across the dimension judges. Keep candidate artifacts under anonymous filenames and omit system branding from the reviewed content. The adapter loads the artifacts and decides which supplied evidence to send to an authorized evaluator. Ranking splits groups that have no comparisons between them, and counts ties as half a win per system.

This supports new evaluations. Reconstructing the paper's exact scores requires the original 250 figure tasks, model configurations and human observations.

### Compare complete lessons on fresh material

Give each system the same teaching request for each task. Save each request as JSON and list it in a suite manifest. Include the activity to try, the concept to check, and a transfer question. Put each offline result at `<system>/<task-id>/lesson.html`. Use short, distinct system directory names and candidate files without product branding.

```json
{
  "tasks": [
    {
      "id": "source-evidence",
      "domain": "geography",
      "request": "source-evidence.json",
      "activity": "Mark two observations and justify a priority.",
      "conceptChecks": "The student connects their priority to the chosen observations.",
      "transfer": "What evidence would help if the comparison used a different time window?"
    }
  ]
}
```

```sh
node scripts/pairwise.mjs suite suite.json first-system second-system new-reviews
node scripts/pairwise.mjs rank ./review-results/*.json
```

Open `new-reviews/index.html` and follow each task link. Reviewers receive the source, the target activity, concept checks, and a transfer prompt. Try the lesson as a learner before entering the ratings. Aggregate the exported judgments with the ranking command. In a learning study, assess transfer with the learner's answer. In a lesson review, record how the artifact prepares a learner to answer it.
