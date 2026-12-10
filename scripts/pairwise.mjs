import { randomInt } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const figureCriteria = {
  structure: "Accuracy of geometry, relative placement, and spatial relationships",
  interactivity: "Correct and usable controls, with meaningful changes in the figure",
  fidelity: "Faithfulness to the supplied figure and source context",
  labels: "Accuracy, placement, and readability of labels and annotations",
  concept: "Correctness of the scientific or mathematical concept",
};
export const lessonCriteria = {
  graphics: "Quality and clarity of the graphics",
  conceptMatch: "How well the graphics embody the target concept",
  explanation: "Clarity and correctness of the explanation",
  engagement: "Attention and willingness to continue",
  learning: "Perceived understanding after completing the lesson",
  usefulness: "Usefulness as independent study material",
};
const slots = ["A", "B"];
const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const validId = value => typeof value === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(value);
const preferred = winner => [...slots, "tie"].includes(winner);

export function blindPair(pair, reverse = randomInt(2) === 1) {
  if (!validId(pair?.id) || typeof pair.domain !== "string" || !pair.domain ||
      !["figure","lesson"].includes(pair.kind) || !Array.isArray(pair.candidates) || pair.candidates.length !== 2 ||
      !pair.candidates.every(item => validId(item?.id) && typeof item.artifact === "string" && item.artifact) ||
      pair.candidates[0].id === pair.candidates[1].id) throw new Error("Provide a pair of distinct candidates for one figure or lesson task");
  const sorted = reverse ? [...pair.candidates].reverse() : pair.candidates;
  return {
    id: pair.id, domain: pair.domain, kind: pair.kind,
    assignment: Object.fromEntries(slots.map((slot,index)=>[slot,sorted[index].id])),
    source: pair.source,
    candidates: Object.fromEntries(slots.map((slot,index)=>[slot,sorted[index].artifact])),
  };
}
function vote(value) {
  if (!preferred(value?.winner) || !Number.isFinite(value.confidence) || value.confidence < 0 ||
      value.confidence > 1 || typeof value.explanation !== "string" || !value.explanation.trim()) {
    throw new Error("A judgment needs winner A/B/tie, confidence 0–1, and comparative explanation");
  }
  return { winner: value.winner, confidence: value.confidence, explanation: value.explanation };
}
export async function judgePair(blind, { judge, aggregate, evaluator }) {
  if (typeof judge !== "function" || typeof aggregate !== "function" || typeof evaluator !== "string" || !evaluator) {
    throw new Error("Provide judge and aggregate callbacks and name the evaluator");
  }
  const { assignment, ...request } = blind;
  const criteria = blind.kind === "figure" ? figureCriteria : lessonCriteria;
  const judgments = Object.fromEntries(await Promise.all(Object.entries(criteria).map(async ([criterion, instruction])=>
    [criterion, vote(await judge({ ...request, criterion, instruction }))])));
  const outcome = vote(await aggregate({ id: blind.id, domain: blind.domain, kind: blind.kind, judgments }));
  return { id: blind.id, domain: blind.domain, kind: blind.kind, assignment, evaluator,
    timestamp: new Date().toISOString(), judgments, ...outcome };
}
export function humanReview(blind, { winner, ratings, comments = "" }) {
  if (!preferred(winner) || typeof comments !== "string") throw new Error("Choose A, B, or tie");
  if (blind.kind === "lesson" && !slots.every(slot => Object.keys(lessonCriteria).every(key =>
    Number.isInteger(ratings?.[slot]?.[key]) && ratings[slot][key] >= 1 && ratings[slot][key] <= 10))) {
    throw new Error("Rate both lessons on all six criteria from 1 to 10");
  }
  const { id, domain, kind, assignment } = blind;
  return { id, domain, kind, assignment, evaluator:"human", timestamp:new Date().toISOString(), winner, ratings, comments };
}
export function summarizeLessonRatings(reviews, { resamples = 10000, seed = 87331 } = {}) {
  const keys = Object.keys(lessonCriteria);
  if (!Number.isInteger(resamples) || resamples < 2 || resamples > 100000 || !Number.isInteger(seed)) {
    throw new Error("Specify a bootstrap seed and from 2 to 100000 resamples");
  }
  const models = new Map();
  for (const review of reviews) {
    if (review.kind !== "lesson" || review.evaluator !== "human") continue;
    humanReview(review, review);
    for (const slot of slots) {
      const id = review.assignment[slot];
      if (!validId(id) || typeof review.domain !== "string") throw new Error("Invalid lesson review assignment");
      if (!models.has(id)) models.set(id, new Map());
      const domains = models.get(id);
      if (!domains.has(review.domain)) domains.set(review.domain, []);
      domains.get(review.domain).push(keys.map(key => review.ratings[slot][key]));
    }
  }
  let rng = seed >>> 0;
  const random = () => {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 2**32;
  };
  const average = values => values.reduce((sum,value)=>sum+value,0)/values.length;
  return [...models].map(([id,strata])=>{
    const sheets=[...strata.values()].flat();
    const domains=[...strata.values()].map(group=>group.map(average));
    const means=Object.fromEntries(keys.map((key,i)=>[key,average(sheets.map(row=>row[i]))]));
    const mean=average(Object.values(means));
    let sampleMean=0, deviation=0;
    for(let run=0;run<resamples;run++){
      let sum=0;
      for(const group of domains) for(let j=0;j<group.length;j++) sum+=group[Math.floor(random()*group.length)];
      const draw=sum/sheets.length;
      const delta=draw-sampleMean;
      sampleMean+=delta/(run+1);
      deviation+=delta*(draw-sampleMean);
    }
    return { id, sheets:sheets.length, means, mean, bootstrapSE:Math.sqrt(deviation/(resamples-1)) };
  });
}
export function summarizeJudgments(reviews,{ iterations = 400 }={}) {
  const totals = new Map(), matches = new Map();
  for(const {assignment,winner} of reviews){
    const {A,B}=assignment ?? {};
    if(!validId(A)||!validId(B)||A===B||!preferred(winner)) throw new Error("Invalid pair result");
    for(const id of [A,B]) if(!totals.has(id)) totals.set(id,{strength:1,wins:0,comparisons:0});
    totals.get(A).wins+=winner==="A"?1:winner==="tie"?.5:0;
    totals.get(B).wins+=winner==="B"?1:winner==="tie"?.5:0;
    totals.get(A).comparisons++;totals.get(B).comparisons++;
    const key=[A,B].sort().join("/");
    matches.set(key,(matches.get(key)??0)+1);
  }
  const ids=[...totals.keys()];
  const groups=[];
  const seen=new Set();
  for(const root of ids){
    if(seen.has(root)) continue;
    const group=[root]; seen.add(root);
    for(let i=0;i<group.length;i++) for(const id of ids){
      if(!seen.has(id)&&matches.has([id,group[i]].sort().join("/"))){ seen.add(id);group.push(id); }
    }
    groups.push(group);
  }
  return groups.map(group=>{
    for(let i=0;i<iterations;i++){
      const updated=group.map(id=>{
        const item=totals.get(id);
        const denominator=group.filter(other=>other!==id).reduce((sum,other)=>
          sum+(matches.get([id,other].sort().join("/"))??0)/(item.strength+totals.get(other).strength),0);
        return Math.max(1e-9,item.wins/denominator);
      });
      const mean=updated.reduce((x,y)=>x+y,0)/group.length;
      group.forEach((id,j)=>{totals.get(id).strength=updated[j]/mean;});
    }
    return group.map(id=>({ id,...totals.get(id), winRate:totals.get(id).wins/totals.get(id).comparisons }))
      .sort((a,b)=>b.strength-a.strength || a.id.localeCompare(b.id));
  });
}
export async function writeBlindReview(blind, manifestPath, output) {
  const directory=dirname(resolve(manifestPath));
  const pair={...blind,candidates:Object.fromEntries(await Promise.all(slots.map(async slot=>[
    slot,await readFile(resolve(directory,blind.candidates[slot]),"utf8"),
  ])))};
  const escaped=value=>value.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
  const brief=blind.source === undefined?"":`<details open><summary>Source task</summary><pre>${
    escaped(typeof blind.source === "string" ? blind.source : JSON.stringify(blind.source,null,2))}</pre></details>`;
  const controls=blind.kind==="lesson"?slots.map(slot=>`<fieldset><legend>${slot}</legend>${Object.entries(lessonCriteria).map(([k,label])=>
    `<label>${escaped(label)} <input required inputmode="numeric" type="number" min="1" max="10" name="${slot}-${k}"></label>`).join("")}</fieldset>`).join(""):"";
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Blind lesson comparison</title><style>
  body{margin:0 auto;padding:1rem;max-width:78rem;font:16px/1.45 system-ui;background:#f3f6f4;color:#223d44}
  .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,30rem),1fr));gap:1rem}iframe{width:100%;height:64vh;border:1px solid #c7d8d3;background:white}
  label{display:block;margin-block:.4rem}fieldset{border:1px solid #c7d8d3}button{padding:.6rem 1rem;background:#164c47;color:white;border:0;border-radius:.4rem}
  pre{white-space:pre-wrap;overflow-wrap:anywhere}
</style><h1>Blind comparison</h1>${brief}<div class="pair">${slots.map(slot=>`<section><h2>${slot}</h2>
<iframe title="Candidate ${slot}" sandbox="allow-scripts" srcdoc="${escaped(pair.candidates[slot])}"></iframe></section>`).join("")}</div>
<form><h2>Judgment</h2><div class="pair">${controls}</div><label>Preference
<select required name="winner"><option value="">Select</option><option>A</option><option>B</option><option value="tie">Tie</option></select></label>
<label>Observations <textarea name="comments"></textarea></label><button>Save judgment</button></form>
<script>
const blind=${JSON.stringify({...blind,candidates:undefined,source:undefined}).replaceAll("<","\\u003c")};
const dimensions=${JSON.stringify(Object.keys(lessonCriteria))};
${humanReview.toString().replace("export ","")}
const slots=["A","B"], preferred=winner=>["A","B","tie"].includes(winner),lessonCriteria=Object.fromEntries(dimensions.map(key=>[key,true]));
document.querySelector("form").addEventListener("submit",event=>{
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const ratings=blind.kind==="lesson"?Object.fromEntries(slots.map(slot=>[slot,Object.fromEntries(dimensions.map(key=>[key,Number(form.get(slot+"-"+key))]))])):undefined;
  const result=humanReview(blind,{winner:form.get("winner"),comments:form.get("comments"),ratings});
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
  const link=document.createElement("a");link.href=url;link.download=blind.id+"-review.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
</script></html>`;
  await writeFile(output,html,{flag:"wx"});
}

export async function writeReviewSuite(manifest, first, second, output) {
  const { tasks } = await readJson(manifest);
  if (!Array.isArray(tasks) || !tasks.length || tasks.some(task => !validId(task?.id) || !task.request) ||
      new Set(tasks.map(task => task.id)).size !== tasks.length) throw new Error("Provide distinct lesson tasks with request files");
  const roots = [resolve(first), resolve(second)];
  const ids = roots.map(root => basename(root));
  const inputs = await Promise.all(tasks.map(async task => {
    const request = await readJson(resolve(dirname(manifest), task.request));
    return blindPair({
      id: task.id, domain: task.domain, kind: "lesson",
      source: { request, activity: task.activity, conceptChecks: task.conceptChecks, transfer: task.transfer },
      candidates: roots.map((root, index) => ({ id: ids[index], artifact: join(root, task.id, "lesson.html") })),
    });
  }));
  await mkdir(output);
  try {
    for (const pair of inputs) await writeBlindReview(pair, manifest, join(output, pair.id + ".html"));
    await writeFile(join(output, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Lesson reviews</title>
<main><h1>Lesson reviews</h1><ul>${inputs.map(pair => `<li><a href="${pair.id}.html">${pair.id}</a></li>`).join("")}</ul></main></html>`);
  } catch (error) {
    await rm(output, { recursive: true, force: true });
    throw error;
  }
}

if(import.meta.main){
  const [mode,...args]=process.argv.slice(2);
  if(mode==="review"&&args.length===2) await writeBlindReview(blindPair(await readJson(args[0])),...args);
  else if(mode==="suite"&&args.length===4) await writeReviewSuite(...args);
  else if(mode==="judge"&&args.length===3){
    const [input,adapter,output]=args;
    const pair=blindPair(await readJson(input));
    const result=await judgePair(pair,(await import(pathToFileURL(resolve(adapter)))).default);
    await writeFile(output,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
  } else if(mode==="rank"&&args.length){
    const reviews=await Promise.all(args.map(readJson));
    const suite=Object.groupBy(reviews,review=>review.kind+" / "+review.domain);
    console.log(JSON.stringify({
      byTopicGroup:Object.fromEntries(Object.entries(suite).map(([group,results])=>[group,summarizeJudgments(results)])),
      lessonRatings:summarizeLessonRatings(reviews),
    },null,2));
  } else throw new Error("Usage: pairwise.mjs review pair.json review.html | suite suite.json first-system second-system reviews | judge pair.json adapter.mjs result.json | rank result.json …");
}
