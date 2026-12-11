import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { blindPair, humanReview, judgePair, lessonCriteria, summarizeJudgments, summarizeLessonRatings, writeReviewSuite } from "../scripts/pairwise.mjs";
import { createHttpTutorAgent, TUTOR_PROTOCOL, TUTOR_RESPONSE_SCHEMA } from "../scripts/tutor-protocol.mjs";

test("dimension judges see stable candidate slots and no system assignment", async () => {
  const pair=blindPair({id:"p7",kind:"figure",domain:"math",candidates:[
    {id:"engine-one",artifact:"first.html"},{id:"engine-two",artifact:"second.html"},
  ]},true);
  const count=[];
  const score={winner:"A",confidence:.7,explanation:"Candidate A shows the highlighted area clearly."};
  const result=await judgePair(pair,{
    evaluator:"stub",
    judge(input) {
      assert.equal(input.assignment,undefined);
      assert.deepEqual(input.candidates,{A:"second.html",B:"first.html"});
      count.push(input.criterion);
      return score;
    },
    aggregate(input) {
      assert.equal(input.assignment,undefined);
      assert.equal(Object.keys(input.judgments).length,5);
      return score;
    },
  });
  assert.equal(count.length,5);
  assert.equal(result.assignment.A,"engine-two");
  assert.equal(summarizeJudgments([result])[0][0].id,"engine-two");
  const tie=humanReview(pair,{winner:"tie"});
  assert.equal(summarizeJudgments([tie])[0][0].winRate,.5);
});
test("a human lesson review includes six ratings for each candidate",()=>{
  const blind=blindPair({id:"sample",domain:"math",kind:"lesson",candidates:[
    {id:"first",artifact:"a.html"},{id:"second",artifact:"b.html"},
  ]},false);
  assert.throws(()=>humanReview(blind,{winner:"A"}),/six criteria/);
  const rating=Object.fromEntries(Object.keys(lessonCriteria).map(key=>[key,8]));
  const result=humanReview(blind,{winner:"A",ratings:{A:rating,B:rating}});
  assert.deepEqual(result.ratings.B,rating);
  assert.deepEqual(summarizeLessonRatings([result],{resamples:20}).map(item=>[item.mean,item.bootstrapSE]),[[8,0],[8,0]]);
});

test("the quality suite compares the same source tasks and retains no partial review", async () => {
  const root = await mkdtemp(join(tmpdir(), "lesson-pairs-"));
  const manifest = join(root, "suite.json");
  const first = join(root, "first");
  const second = join(root, "second");
  const output = join(root, "reviews");
  try {
    const tasks = [
      { id: "chart", domain: "math", request: "chart.json", transfer: "Read a second point on the chart." },
      { id: "experiment", domain: "science", request: "experiment.json", transfer: "Explain a new measurement." },
    ];
    await writeFile(manifest, JSON.stringify({ tasks }));
    for (const task of tasks) {
      await writeFile(join(root, task.request), JSON.stringify({ objective: task.transfer }));
      for (const [folder, text] of [[first, "Candidate lesson one"], [second, "Candidate lesson two"]]) {
        const lesson = join(folder, task.id);
        await mkdir(lesson, { recursive: true });
        await writeFile(join(lesson, "lesson.html"), `<h1>${text}</h1>`);
      }
    }
    const missing = join(second, tasks.at(-1).id, "lesson.html");
    await rm(missing);
    await assert.rejects(writeReviewSuite(manifest, first, second, output), { code: "ENOENT" });
    await assert.rejects(access(output), { code: "ENOENT" });
    await writeFile(missing, "<h1>Candidate lesson two</h1>");
    await writeReviewSuite(manifest, first, second, output);
    for (const task of tasks) {
      const review = await readFile(join(output, task.id + ".html"), "utf8");
      assert.ok(review.includes(task.transfer));
      assert.match(review, /Candidate lesson one/);
      assert.match(review, /Candidate lesson two/);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("an HTTP agent receives the versioned payload and abort signal",async()=>{
  const abort=new AbortController();
  let payload;
  const ask=createHttpTutorAgent("/agent",{
    fetchImpl:async (path,options)=>{
      assert.equal(path,"/agent");
      assert.equal(options.signal,abort.signal);
      assert.equal(options.headers.get("content-type"),"application/json");
      payload=JSON.parse(options.body);
      return Response.json({text:"Ready",commands:[{type:"noop"}]});
    },
  });
  assert.equal((await ask({protocol:TUTOR_PROTOCOL,requestId:"req-1",responseSchema:TUTOR_RESPONSE_SCHEMA,signal:abort.signal})).text,"Ready");
  assert.equal(payload.protocol,"lesson-tutor/1");
  assert.ok(payload.responseSchema.properties.commands.items.oneOf.length>=10);
  assert.equal(payload.signal,undefined);
});
