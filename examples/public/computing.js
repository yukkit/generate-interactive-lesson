const animate=false;
function render(v,scene) {
  switch (spec.id) {
    case "p4": return insertion(v);
    case "p5": return bellman(v);
    case "p14": return unet(v);
    case "p15": return lineGraph(v);
    case "p17": return estimate(v);
    case "p19": return projection(v);
  }
}
function insertion({step,code}) {
  const values=[5,2,4,6,1,3], choices={
    "<":(key,x)=>key<x, "<=":(key,x)=>key<=x, ">":(key,x)=>key>x, ">=":(key,x)=>key>=x
  };
  const match=code.trim().match(/^key\s*(<=|>=|<|>)\s*a\[j\]$/);
  const compare=choices[match?.[1]];
  let shifts=0, current=0;
  if (compare) for(let i=1;i<=step;i++){
    const key=values[i];
    let j=i-1;
    while(j>=0&&compare(key,values[j])) { values[j+1]=values[j]; j--; shifts++; }
    values[j+1]=key;
    current=j+1;
  }
  center(320,60,"已排序的前缀用绿色表示");
  values.forEach((value,i)=>{
    const x=56+i*93;
    const h=value*30;
    rect(x,284-h,62,h,i<=step&&compare?"#b8ddcc":"#d1e4ec",{stroke:i===current?colors.orange:colors.blue,"stroke-width":i===current?4:1.5});
    center(x+31,272-h,value,{"font-size":23});
    center(x+31,311,i+1,{fill:colors.quiet,"font-size":23});
  });
  note(compare?`完成 ${step} 次插入　共右移 ${shifts} 次　${values.join(" · ")}`:"可编辑比较表达式，例如 key < a[j] 或 key > a[j]。");
}
const nodes={s:[86,183],t:[276,94],y:[276,273],x:[496,94],z:[496,273]};
function bellman({pass,rule,cycle}) {
  const edges=[["s","t",6],["s","y",7],["t","x",5],["t","y",8],["t","z",-4],["y","x",-3],["y","z",9],
    ["x","t",-2],["z","s",cycle?-2:2],["z","x",7]];
  let d={s:0,t:Infinity,y:Infinity,x:Infinity,z:Infinity},changed=new Set();
  for(let i=0;i<pass;i++){
    const previous=d;
    d={...previous}; changed=new Set();
    for(const [u,w,cost] of edges) {
      const candidate=previous[u]+(rule==="weighted"?cost:0);
      if(candidate<d[w]) {d[w]=candidate; changed.add(w);}
    }
  }
  edges.forEach(([u,w,cost],i)=>{
    const [a,b]=nodes[u],[x,y]=nodes[w],vx=x-a,vy=y-b,len=Math.hypot(vx,vy);
    const dx=vx/len,dy=vy/len,off=edges.some(([j,k])=>j===w&&k===u)?7:0;
    arrow(a+dx*32-dy*off,b+dy*32+dx*off,x-dx*33-dy*off,y-dy*33+dx*off, cost<0?colors.orange:colors.grid);
    const ratio=i%3===0?.40:.56;
    label(a+vx*ratio-dy*(off+11),b+vy*ratio+dx*(off+11),cost,{fill:cost<0?colors.orange:colors.ink});
  });
  for(const [id,[x,y]] of Object.entries(nodes)){
    circle(x,y,27,changed.has(id)?"#bde5d0":"#e4edf0",{stroke:colors.blue,"stroke-width":2});
    center(x,y-3,id,{"font-weight":650});
    center(x,y+17,Number.isFinite(d[id])?d[id]:"∞",{"font-size":16});
  }
  note(`第 ${pass} 轮　${changed.size} 个距离更新　${cycle?"已放入可达负环试验":rule==="weighted"?"使用 d[u] + w 进行松弛":"故意忽略边权，观察失真"}`);
}
function unet({depth,time,skip}) {
  const coords=[[60,101],[138,146],[218,192],[297,242],[376,192],[456,146],[536,101]];
  center(320,54,`时间条件 t = ${time}`);
  line(68,66,576,66,colors.lilac,{"stroke-dasharray":"6 4"});
  const layers=["256","128","64","32","64","128","256"];
  const selected=coords[depth];
  coords.forEach(([x,y],i)=>{
    if(i>0) arrow(coords[i-1][0]+46,coords[i-1][1]+19,x,y+19,colors.ink);
    line(x+22,67,x+22,y-3,colors.lilac,{"stroke-dasharray":"3 4"});
    rect(x,y,46,38,depth===i?(i<3?"#b7dbea":"#b5ddc7"):"#e5eef0",
      {stroke:depth===i?colors.orange:colors.blue,"stroke-width":depth===i?3:1.4});
    center(x+23,y+62,layers[i],{"font-size":17});
  });
  if(skip) for(let i=0;i<3;i++){
    const [x,y]=coords[i],[a,b]=coords[6-i];
    path(`M ${x+48} ${y+9} Q 320 ${y-54} ${a} ${b+9}`,{stroke:colors.green,"stroke-dasharray":"5 4"});
  }
  const amount=time/1000;
  for(let a=0;a<15;a++) for(let b=0;b<9;b++){
    const noise=((a*127+b*199)%157)/156;
    const signal=Math.exp(-((a-7)**2+(b-4)**2)/14);
    const shade=Math.round(248-180*(amount*noise+(1-amount)*signal));
    rect(61+a*8,249+b*8,8,8,`rgb(${shade},${shade},${Math.min(255,shade+15)})`,{rx:0});
  }
  label(selected[0]-15,343,"选中阶段",{fill:colors.orange,"font-size":20});
  note(`空间尺寸 ${layers[depth]} × ${layers[depth]}　跳接${skip?"传递同尺度细节":"关闭"}　噪声示意，未运行模型`);
}
const edges=[[0,1],[0,2],[1,2],[1,3],[2,3]];
function lineGraph({step,pick,transfer}) {
  const original=[[120,94],[70,237],[210,220],[236,110]];
  const turned=[[413,84],[536,106],[443,180],[566,236],[401,268]];
  center(151,48,"原图");
  center(487,48,"线图");
  edges.forEach(([a,b],i)=>{
    line(...original[a],...original[b],i===pick?colors.orange:colors.blue,{"stroke-width":i===pick?5:2});
    const [x,y]=original[a],[xx,yy]=original[b];
    label((x+xx)/2+5,(y+yy)/2-8,"e"+(i+1),{"font-size":23});
  });
  original.forEach(([x,y],i)=>{circle(x,y,18,"#c6e0e9",{stroke:colors.blue});center(x,y+5,i+1);});
  for(let i=0;i<step;i++) for(let j=i+1;j<step;j++)
    if(edges[i].some(node=>edges[j].includes(node))) line(...turned[i],...turned[j],i===pick||j===pick?colors.orange:colors.grid,{"stroke-width":i===pick||j===pick?4:2});
  turned.slice(0,step).forEach(([x,y],i)=>{
    circle(x,y,24,i===pick?"#f2d0a8":"#c4e0d6",{stroke:colors.green,"stroke-width":2});
    center(x,y+5,transfer?`${[6,2,9,5,3][i]}`:"e"+(i+1));
  });
  note(`已建立 ${step} 个边节点　${transfer?"数字是原边特征":"相邻关系来自原图的共享顶点"}`);
}
function estimate({slope,intercept}) {
  const data=series(t=>[t,.77*t+.52+.24*Math.sin(13*t)+.1*Math.cos(24*t)],-2,2,27);
  const mse=(m,b)=>data.reduce((sum,[x,y])=>sum+(y-m*x-b)**2,0)/data.length;
  const px=x=>172+55*x, py=y=>206-44*y;
  line(44,206,298,206,colors.grid); line(172,64,172,309,colors.grid);
  data.forEach(([x,y])=>{
    line(px(x),py(y),px(x),limit(py(slope*x+intercept),44,322),colors.orange,{opacity:.35});
    circle(px(x),py(y),3.8,colors.ink);
  });
  plot(series(x=>[px(x),limit(py(slope*x+intercept),44,322)],-2,2),colors.blue);
  const l=365,t=70,w=232,h=200;
  for(let i=0;i<24;i++) for(let j=0;j<22;j++){
    const loss=mse(-.4+2.2*(i+.5)/24,1.5-2*(j+.5)/22);
    const value=limit(loss/3,0,1);
    rect(l+i*w/24,t+j*h/22,w/24+1,h/22+1,`hsl(${169-95*value} 49% ${47+34*value}%)`,{rx:0});
  }
  const x=l+(slope+.4)*w/2.2,y=t+(1.5-intercept)*h/2;
  circle(x,y,9,colors.orange,{stroke:colors.paper,"stroke-width":2});
  handle("slope",x,y,[2.2/w,0],{id:"intercept",by:[0,-2/h]});
  center(477,50,"均方误差地形");
  center(472,302,"斜率 →");
  note(`截距 ${f(intercept)}　斜率 ${f(slope)}　平均平方误差 ${f(mse(slope,intercept),3)}`);
}
function projection({depth,spin,blend}) {
  const a=spin*pi/180;
  const vertices=[[-1,-1,-1],[-1,-1,1],[-1,1,-1],[-1,1,1],[1,-1,-1],[1,-1,1],[1,1,-1],[1,1,1]];
  const turn=([x,y,z])=>[x*Math.cos(a)-z*Math.sin(a),y,x*Math.sin(a)+z*Math.cos(a)];
  const world=([x,y,z])=>[143+61*x+18*(z+depth),189-58*y];
  const screen=([x,y,z])=>{
    const s=(1-blend)+blend*4/(4+depth+z);
    return [491+61*x*s,189-58*y*s];
  };
  rect(380,62,223,254,"#e6f0ee",{stroke:colors.green});
  const rotated=vertices.map(turn);
  rotated.forEach((value,i)=>{
    for(const b of [1,2,4]) if(!(i&b)){
      line(...world(value),...world(rotated[i|b]),colors.blue);
      line(...screen(value),...screen(rotated[i|b]),colors.green);
    }
  });
  for(const i of [0,2,4,6]) line(...world(rotated[i]),...screen(rotated[i]),colors.grid,{"stroke-dasharray":"5 5"});
  const handleAt=world([0,0,0]);
  handle("depth",...handleAt,[1/26,0]);
  const xs=rotated.map(point=>screen(point)[0]);
  center(218,48,"三维空间");
  center(491,48,"成像平面");
  note(`深度 ${f(depth,1)}　投影宽度 ${f((Math.max(...xs)-Math.min(...xs))/61)}　透视比例 ${f(blend*100,0)}%`);
}
