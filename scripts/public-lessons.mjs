import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { topics } from "../examples/public/topics.mjs";
import { compileLesson, writeHtml } from "./build.mjs";
import { verifyLesson } from "./browser.mjs";
import { evaluateExpression } from "./expression.mjs";

const here = name => readFile(new URL("../examples/public/" + name, import.meta.url), "utf8");
const json = value => JSON.stringify(value, null, 2) + "\n";
const escaped = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const labels = ["model", "guide", "result"];

export async function publicLesson(spec, root) {
  const [drawing, runtime] = await Promise.all([here(spec.file + ".js"), here("scene.js")]);
  const figure = `<!doctype html><html lang="zh-Hans"><meta charset="utf-8">
<style>
  *{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;color:#1f3a49;background:#f8fbfa;font:14px system-ui,sans-serif}
  body{display:flex;flex-direction:column;padding:0 .75rem .6rem;gap:.2rem}
  svg{display:block;width:100%;flex:1 1 0;min-height:0;touch-action:none}
  output{font-variant-numeric:tabular-nums}
  #result{display:block;text-align:center;color:#294d5b;min-height:1.5em;background:#e7f0ed;border-radius:.3rem;padding:.25rem;font-size:clamp(10px,2.7vw,14px)}
  #result[hidden]{display:none}#result.focused{background:#f8e1b8;color:#592d17}
  #controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.25rem .6rem}
  #controls label{display:grid;align-items:center;grid-template-columns:auto minmax(0,1fr) auto;gap:.3rem;font-size:clamp(10px,2.6vw,13px)}
  #controls label:has(textarea){grid-column:1/-1}
  #controls input:not([type=checkbox]),#controls select,#controls textarea{width:100%;min-width:0;font-size:inherit}
  #controls :is(input,textarea,select):disabled{opacity:.65}
  svg [tabindex]:focus-visible{stroke:#b45724;stroke-width:4px}
</style>
<svg viewBox="0 0 640 360" role="group" aria-label="${escaped(spec.title)}"></svg>
<output id="result" data-part="result"></output><div id="controls"></div>
<script>const spec=${JSON.stringify(spec).replaceAll("<","\\u003c")};\n${evaluateExpression.toString()}\n${drawing}\n${runtime}</script></html>`;
  await mkdir(root,{recursive:true});
  await writeFile(join(root,"figure.html"),figure);
  const plan = {
    version:1,id:`public-${spec.id}`,title:spec.title,summary:spec.idea,language:"zh-Hans",
    start:"observe",objectives:[{id:"concept",text:spec.takeaway}],
    sourceUnitIds:[`source-${spec.id}`],
    acts:[{id:"lesson",objectiveIds:["concept"],sourceUnitIds:[`source-${spec.id}`],beats:[
      {id:"observe",type:"explain",next:"lab",intent:"形成观察预期"},
      {id:"lab",type:"explore",next:"checkpoint",intent:"操作模型并用读数比较"},
      {id:"checkpoint",type:spec.quiz.between?"free-response":"mcq",next:"recap",onWrong:"hint",grants:["concept"],intent:"检验关键推论"},
      {id:"hint",type:"explain",next:"checkpoint",intent:"针对错误给出观察线索"},
      {id:"recap",type:"end",intent:"概括可迁移的关系"},
    ]}],
  };
  const fixed=Object.fromEntries(spec.controls.map(control=>[control.id,control.initial]));
  const pose=(scene,options={})=>({id:"diagram",scene,...options});
  const quiz=spec.quiz.between ? {
    response:{label:"输入数值",between:spec.quiz.between,samples:spec.quiz.samples,
      correctFeedback:spec.quiz.rightFeedback,wrongFeedback:spec.quiz.wrongFeedback},
  } : {
    choices:[
      {label:spec.quiz.correct,correct:true,feedback:spec.quiz.rightFeedback},
      {label:spec.quiz.wrong,correct:false,feedback:spec.quiz.wrongFeedback},
    ],
  };
  if(Number(spec.id.slice(1))%2===0 && quiz.choices) quiz.choices.reverse();
  const content = {
    tutor:{brief:`${spec.idea}\n${spec.takeaway}`,fallback:spec.quiz.wrongFeedback},
    figures:{diagram:{kind:"html",file:"figure.html",title:spec.title,controls:Object.keys(fixed),
      scenes:{overview:labels,lab:labels}}},
    beats:{
      observe:{title:"先观察",text:spec.idea,figure:pose("overview",{values:fixed,highlight:["model"]})},
      lab:{title:"操作模型",text:spec.task,controls:spec.controls,figure:pose("lab")},
      checkpoint:{title:"检验你的判断",text:spec.quiz.question,...quiz},
      hint:{title:"换个角度想",text:"回想刚才哪些量被固定、哪些量随操作变化。把反馈中的关系应用到这道题。",hint:spec.quiz.wrongFeedback},
      recap:{title:"把关系带走",text:spec.takeaway,figure:pose("overview",{values:fixed})},
    },
  };
  const lab=plan.acts[0].beats[1];
  if(spec.id==="p8" || spec.id==="p15"){
    const id=spec.id==="p8"?"stage":"step";
    const control=spec.controls.find(item=>item.id===id);
    lab.goal={control:id,equals:control.max};
    content.beats.lab.goalGestures=Array.from({length:control.max-control.initial},()=>({control:id,gesture:control.gesture}));
  }
  await Promise.all([writeFile(join(root,"plan.json"),json(plan)),writeFile(join(root,"content.json"),json(content))]);
  return {plan,content,root};
}
export async function publishPublicLessons(output,{ selected=topics, verify=false, tutorOrigin }={}) {
  const records=[];
  for(const topic of selected){
    const root=join(output,topic.id);
    const {plan,content}=await publicLesson(topic,root);
    const lesson=await compileLesson(plan,content,{root,tutorOrigin});
    await writeHtml(join(root,"index.html"),lesson.html);
    if(verify){
      const {issues,replay}=await verifyLesson(plan,content,{root});
      records.push({id:topic.id,issues,pass:Boolean(replay)&&issues.every(issue=>issue.severity!=="error")});
      process.stderr.write(`${topic.id} ${records.at(-1).pass?"通过":"失败"} (${issues.length} 项发现)\n`);
    }
  }
  const cards=Object.groupBy(selected,topic=>topic.domain);
  const gallery=`<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>互动 STEM 课例库</title><style>
  :root{font:16px/1.55 system-ui,sans-serif;background:#eef3f1;color:#172e34}
  body{margin:0 auto;max-width:74rem;padding:clamp(1rem,5vw,4rem)}
  header{padding:2rem 0;border-bottom:1px solid #b5ccc4}h1{font-size:clamp(2rem,6vw,3.7rem);line-height:1.05;margin:0;color:#1c4e46}
  header p{max-width:65ch;margin-bottom:0}section{margin-top:2rem}h2{font-size:1.45rem}
  ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.7rem 1rem;padding:0;list-style:none}
  li{background:#fff;border:1px solid #cfdfd9;border-radius:.6rem;padding:1rem}li p{margin:.4rem 0 .65rem;font-size:.9rem}
  a{color:#235d55;text-underline-offset:.22em}li>a:first-child{font-weight:700;color:#184a43}nav{font-size:.83rem;display:flex;gap:1rem;flex-wrap:wrap}
</style><header><h1>互动 STEM 课例库</h1><p>在浏览器里改变参数、操作图形，再用观察结果回答一个问题。每堂课均可独立离线使用。</p></header>
<main><p><a href="./compare.html">比较同一主题的公开参考版本</a>${verify ? ' · <a href="./verification.json">浏览器验证报告</a>' : ""}</p>
${Object.entries(cards).map(([domain,group])=>`<section><h2>${domain}</h2><ul>${group.map(topic=>`<li>
<a href="./${topic.id}/index.html">${escaped(topic.title)}</a><p>${escaped(topic.idea)}</p>
<nav><a href="./${topic.id}/figure.html">单独操作图形</a><a href="./compare.html?topic=${topic.id}">同主题对比</a></nav></li>`).join("")}</ul></section>`).join("")}</main></html>`;
  await writeHtml(join(output,"index.html"),gallery);
  const [referenceData, compare] = await Promise.all([here("references.json").then(JSON.parse), here("compare.html")]);
  const referenceTopics = selected.map(({ id, title }) => ({ id, title, ...referenceData[id] }));
  await writeHtml(join(output,"compare.html"),compare.replace("/* DATA */",
    JSON.stringify(referenceTopics).replaceAll("<","\\u003c")));
  if(verify) await writeFile(join(output,"verification.json"),json({total:records.length,passed:records.filter(record=>record.pass).length,cases:records}));
  return records;
}
if(import.meta.main){
  const [output,...args]=process.argv.slice(2);
  if(!output) throw new Error("Usage: node scripts/public-lessons.mjs output-directory [--verify] [p1 p2 ...]");
  const ids=args.filter(arg=>arg!=="--verify");
  const selected=ids.length?ids.map(id=>{
    const candidate=topics.find(topic=>topic.id===id);
    if(!candidate) throw new Error("Unknown public topic "+id);
    return candidate;
  }):topics;
  const result=await publishPublicLessons(resolve(output),{selected,verify:args.includes("--verify")});
  if(result.some(record=>!record.pass)) process.exitCode=1;
}
