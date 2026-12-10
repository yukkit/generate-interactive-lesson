const animate = spec.id === "p12" || spec.id === "p8";
function render(v,scene) {
  switch (spec.id) {
    case "p8": return fuel(v);
    case "p9": return scatter(v);
    case "p10": return electrons(v);
    case "p11": return enzyme(v);
    case "p12": return pendulum(v,scene);
    case "p13": return capacitor(v);
    case "p16": return substitution(v);
    case "p18": return pinhole(v);
    case "p20": return telescope(v);
  }
}
const deg = a=>a*pi/180;
const sinc = x=>Math.abs(x)<1e-7?1:Math.sin(x)/x;
function tabs(title,left,right) {
  label(52,43,title,{"font-size":21,"font-weight":650});
  if(left) label(54,329,left);
  if(right) label(408,329,right);
}
function pendulum({angle,length,gravity},scene) {
  const a=deg(angle), period=2*pi*Math.sqrt(length/gravity);
  const swing=scene==="lab" ? a*Math.cos(tick*2*pi/period) : a;
  const ox=185, oy=82, arm=70+length*61;
  const x=ox+arm*Math.sin(swing), y=oy+arm*Math.cos(swing);
  const sx=ox+arm*Math.sin(a),sy=oy+arm*Math.cos(a);
  tabs("摆线与回复力");
  line(ox,oy,ox,332,colors.grid,{"stroke-dasharray":"5 5"});
  line(ox,oy,x,y,colors.ink,{"stroke-width":4});
  circle(ox,oy,7,colors.ink);
  circle(x,y,16,"#bad7e6",{stroke:colors.blue,"stroke-width":2});
  arrow(x,y,x,y+42,colors.orange);
  if (Math.abs(swing)>.02) arrow(x,y,x-58*Math.sin(swing)*Math.cos(swing),y+58*Math.sin(swing)**2,colors.green);
  circle(sx,sy,17,"none",{stroke:colors.blue,"stroke-dasharray":"4 4"});
  handle("angle",sx,sy,[.30,-.20]);
  line(385,242,593,242,colors.grid);
  line(390,296,390,113,colors.grid);
  plot(series(t=>[390+30*t,242-70*Math.sin(a)*Math.cos(2*pi*t/period)],0,6.7),colors.blue);
  center(488,95,"角位移随时间");
  note(`θ₀ = ${angle}°　小角近似周期 T = ${f(period)} s　g = ${gravity} m/s²`);
}
function capacitor({radius,length}) {
  const R=130, inside=R-12, r=radius*inside, x=182,y=195, capacitance=2*pi*8.854*length/Math.log(1/radius);
  tabs("同轴电容器");
  circle(x,y,R,"#d0e0e6",{stroke:colors.blue,"stroke-width":4});
  circle(x,y,inside,colors.paper);
  for(let i=0;i<12;i++){
    const a=i*pi/6;
    arrow(x+(r+9)*Math.cos(a),y+(r+9)*Math.sin(a),x+(R-16)*Math.cos(a),y+(R-16)*Math.sin(a),colors.lilac);
  }
  circle(x,y,r,"#bddecf",{stroke:colors.green,"stroke-width":3});
  center(x,y+5,"+Q");
  handle("radius",x+r,y,[1/inside,0]);
  const w=118+length*92;
  rect(369,123,w,127,"#cbdde6",{stroke:colors.blue});
  rect(369,158,w,57,"#add4c3",{stroke:colors.green});
  shape("ellipse",{cx:369+w,cy:187,rx:13,ry:64,fill:"#d6e8ec",stroke:colors.blue});
  center(364+w/2,286,`L = ${f(length,1)} m`);
  note(`外半径固定为 1 m　C = 2πε₀L / ln(R/r) ≈ ${f(capacitance,1)} pF`);
}
function lens(x,y,height,concave) {
  const d=concave?`M ${x-15} ${y-height} Q ${x+6} ${y} ${x-15} ${y+height} H ${x+15} Q ${x-6} ${y} ${x+15} ${y-height} Z`:
    `M ${x} ${y-height} Q ${x-34} ${y} ${x} ${y+height} Q ${x+34} ${y} ${x} ${y-height} Z`;
  path(d,{fill:"#b0d7e8",stroke:colors.blue,opacity:.84});
}
function telescope({separation,objective,eyepiece,field}) {
  const x=180,y=183,scale=2.35,x2=x+separation*scale, focus=x+objective*scale;
  tabs("伽利略望远镜","凸物镜","凹目镜");
  line(35,y,601,y,colors.grid,{"stroke-dasharray":"5 6"});
  line(142,291,545,291,colors.quiet);
  lens(x,y,85,false);
  lens(x2,y,73,true);
  const angle=Math.tan(deg(field));
  for(const height of [-48,0,48]){
    const v=angle-height/(objective*scale);
    const hit=height+v*(x2-x);
    const exit=v+hit/(eyepiece*scale);
    plot([[47,y+height-angle*(x-47)],[x,y+height],[x2,y+hit],[602,y+hit+exit*(602-x2)]],colors.orange,{"stroke-width":2});
  }
  if (focus<590) { circle(focus,y,5,colors.lilac); center(focus,106,"物镜焦点",{fill:colors.lilac}); }
  handle("separation",x2,268,[1/scale,0]);
  note(`镜间距 D = ${separation} mm　无焦条件 D = f₁ − |f₂| = ${objective-eyepiece} mm　理想角放大 ${f(objective/eyepiece)}×`);
}
function pinhole({aperture,position,barrier}) {
  const x0=77,x1=304,x2=562,y=147+position*45;
  tabs("小孔如何保留光线方向");
  poly([[x0,100],[x0-24,161],[x0+24,161]],"#abd9c4",colors.green);
  rect(x0-6,161,12,66,colors.green);
  const cap=barrier?aperture*31:104;
  if(barrier){
    line(x1,56,x1,y-cap,colors.ink,{"stroke-width":9});
    line(x1,y+cap,x1,311,colors.ink,{"stroke-width":9});
  }
  line(x2,64,x2,311,colors.grid,{"stroke-width":8});
  for(const [height,color] of [[100,colors.green],[227,colors.orange]]){
    const dest=y+(y-height)*(x2-x1)/(x1-x0), spread=cap*(1+(x2-x1)/(x1-x0));
    const rays=[-cap,cap].map(offset=>[y+offset,limit(dest+offset*(1+(x2-x1)/(x1-x0)),56,313)]);
    poly([[x0,height],[x1,rays[0][0]],[x2,rays[0][1]],[x2,rays[1][1]],[x1,rays[1][0]]],color,"none",{opacity:.15});
    for(const [slot,end] of rays) plot([[x0,height],[x1,slot],[x2,end]],color,{"stroke-width":2});
    line(x2,limit(dest-spread,56,313),x2,limit(dest+spread,56,313),color,{"stroke-width":6});
  }
  handle("position",x1,y,[0,1/45]);
  note(barrier?`孔径 ${f(aperture,2)} cm　几何模糊宽度与孔径成正比　图像上下倒置`:"无光阑时，物体的多个区域把光投向同一墙面位置。");
}
function fuel({stage,feed}) {
  const active=feed==="both", flow=feed==="oxygen"?0:1;
  tabs("质子交换膜燃料电池");
  rect(151,79,100,210,"#cde4da",{stroke:colors.green});
  rect(257,79,96,210,"#e2ddef",{stroke:colors.lilac});
  rect(359,79,106,210,"#cddfeb",{stroke:colors.blue});
  center(201,111,"阳极");
  center(306,111,"质子膜");
  center(411,111,"阴极");
  if(feed!=="oxygen") arrow(58,170,145,170,colors.green);
  if(feed!=="hydrogen") arrow(562,170,472,170,colors.blue);
  label(61,151,"H₂");
  label(531,151,"O₂");
  if(stage>=1) center(201,251,"H₂ → 2H⁺ + 2e⁻",{"font-size":20});
  if(stage>=2 && flow){
    arrow(223,183,392,183,colors.lilac);
    path("M 205 78 V 50 H 413 V 78",{stroke:colors.orange});
    rect(293,38,35,23,"#f6ce86",{stroke:colors.orange});
    if(active) circle(211+190*((tick%2)/2),50,6,colors.orange);
    center(308,209,"H⁺");
  }
  if(stage>=3) center(410,248,"O₂ + 4H⁺ + 4e⁻",{"font-size":20});
  if(stage>=3) center(410,272,"→ 2H₂O",{"font-size":20});
  if(stage>=3 && active) arrow(474,234,560,234,colors.blue);
  note(active ? ["查看反应物流向","阳极氧化产生质子和电子","质子穿过膜，电子走外电路","阴极生成水，电路持续供能"][stage] : "缺少一种反应气体，持续发电停止。");
}
function scatter({count,impact,foil}) {
  const cx=299,cy=181, golden=foil==="nucleus";
  tabs("α 粒子穿过金箔");
  rect(cx-11,79,22,218,"#f8e2a9",{stroke:colors.orange});
  circle(cx,cy,golden?12:32,golden?colors.orange:"#e4ce7d",{opacity:.8});
  path("M 115 76 A 244 168 0 1 1 115 290",{stroke:colors.green,"stroke-width":5});
  let back=0;
  for(let i=0;i<count;i++){
    const b=(i===0 ? impact*6 : (((i*73)%131)-65))*.98;
    const angle=(golden ? 2*Math.atan2(3,Math.abs(b)+.08) : .14*Math.exp(-Math.abs(b)*.03))*Math.sign(b||1);
    if(Math.cos(angle)<0) back++;
    const x=cx+222*Math.cos(angle), y=limit(cy+b+160*Math.sin(angle),69,310);
    plot([[66,cy+b],[cx,cy+b],[x,y]],i===0?colors.orange:"#85a5ae",{opacity:i===0?1:.42,"stroke-width":i===0?4:1.5});
    if(i===0) handle("impact",cx-36,cy+b,[0,1/6]);
  }
  note(`${count} 个入射样本中 ${back} 个散射超过 90°　${golden?"集中正电核":"弥散正电荷"}模型（示意）`);
}
function electrons({count,separation,model}) {
  tabs("电子在屏上的逐点积累");
  const quantum=model==="wave", spacing=100/separation;
  line(125,83,125,142,colors.ink,{"stroke-width":7});
  line(125,149,125,179,colors.ink,{"stroke-width":7});
  line(125,186,125,261,colors.ink,{"stroke-width":7});
  arrow(47,167,115,167,colors.blue);
  rect(198,66,386,155,"#e4eef0",{stroke:colors.grid});
  const density=x=>quantum ? Math.cos(pi*x/spacing)**2*sinc(x/108)**2 :
    .5*Math.exp(-(((x-23)/30)**2))+.5*Math.exp(-(((x+23)/30)**2));
  const cdf=[0];
  const steps=240;
  for(let i=0;i<steps;i++) cdf.push(cdf.at(-1)+density(-182+364*i/steps));
  for(let i=0;i<count;i++){
    const target=((i*0.61803398875)%1)*cdf.at(-1);
    const x=cdf.findIndex(v=>v>=target);
    circle(207+364*x/steps,76+(i*59%132),2.2,colors.blue,{opacity:.58});
  }
  plot(series(x=>[389+x,312-66*density(x)],-182,182,180),colors.lilac);
  note(`已记录 ${count} 个电子　${quantum?`条纹间距 Δx 与 1/d 成正比（相对值 ${f(1/separation)}）`:"经典模型仅叠加两束粒子的位置分布"}`);
}
function enzyme({approach,flex,substrate}) {
  tabs("底物和活性位点怎样互相匹配");
  for(const [cx,changed] of [[170,false],[472,flex]]){
    const bound=changed?limit((approach-.51)*2,0,1):0;
    const d=substrate==="wide"?40:29;
    const rim=27+bound*(d-27);
    path(`M ${cx-98} 286 C ${cx-112} 170,${cx-65} 136,${cx-rim} 145 L ${cx-rim} 213 Q ${cx} ${245-bound*19} ${cx+rim} 213 L ${cx+rim} 145 C ${cx+78} 136,${cx+117} 184,${cx+98} 286 Z`,
      {fill:changed?"#d0e4d7":"#cce2ed",stroke:changed?colors.green:colors.blue});
    const bottom=83+approach*(substrate==="wide"&&!changed?70:130);
    poly([[cx-d,bottom-38],[cx+d,bottom-38],[cx+d,bottom-11],[cx,bottom],[cx-d,bottom-11]],"#f1ce9e",colors.orange);
    if(cx===472) handle("approach",cx,bottom-25,[0,.006]);
    center(cx,312,cx===170?"刚性位点":"可变形位点");
  }
  note(approach<.55?"正在接近活性位点":substrate==="wide"?"较宽底物考验位点能否调整":"互补底物可以进入符合形状的位点");
}
function substitution({bulk,progress}) {
  const obstruct=bulk==="methyl"?0:bulk==="ethyl"?1:bulk==="isopropyl"?2:3;
  const size=21+14*obstruct, x=310,y=180,flip=2*progress-1;
  tabs("SN2 背面进攻与构型反转");
  circle(x-74,y-64,size,"#d7cde7",{opacity:.65});
  circle(x-80,y+68,size,"#d7cde7",{opacity:.65});
  const brX=421+progress*145,neX=100+progress*113;
  line(x,y,brX,y,colors.orange,{"stroke-dasharray":progress>.45?"6 5":""});
  line(neX,y,x,y,colors.green,{"stroke-dasharray":progress<.55?"6 5":""});
  for(const [dx,dy,labelText] of [[78*flip,-92,"R"],[-55*flip,83,"H"],[42*flip,55,"R′"]]){
    const p=[x+dx,y+dy];
    poly([[x,y],[p[0]-5,p[1]],[p[0]+6,p[1]]],flip>0?"#91aebe":"#d4e3e8",colors.blue);
    center(p[0],p[1]+(dy<0?-13:25),labelText);
  }
  circle(x,y,22,colors.ink);
  center(x,y+6,"C",{fill:"white"});
  label(brX-7,y-16,"Br",{fill:colors.orange});
  label(neX-18,y-16,"Nu⁻",{fill:colors.green});
  handle("progress",neX,y+35,[1/113,0]);
  note(`相对空间阻挡：${["小","较小","较大","大"][obstruct]}　反应进度 ${f(progress*100,0)}%　离去基团与亲核试剂位于相反侧`);
}
