const animate = false;
const rad = degrees => degrees*pi/180;
function render(v,scene) {
  switch (spec.id) {
    case "p1": return squeeze(v);
    case "p2": return tetrahedron(v);
    case "p3": return polar(v);
    case "p6": return pressure(v);
    case "p7": return cross(v);
  }
}
function squeeze({angle,pick}) {
  const ox=158, oy=262, radius=Math.min(140,205/Math.tan(angle));
  const cx=ox+radius*Math.cos(angle), cy=oy-radius*Math.sin(angle);
  line(ox,oy,318,oy,colors.quiet);
  line(ox,oy,ox,83,colors.quiet);
  const area=[Math.sin(angle),angle,Math.tan(angle)].map(value=>value/2);
  const max=Math.max(1,area[2]);
  const fills=["#a9cddc","#b8dfca","#f4d2ae"];
  const highlight=index=>String(index)===pick ? 1 : .55;
  poly([[ox,oy],[ox+radius,oy],[ox+radius,oy-radius*Math.tan(angle)]],fills[2],colors.orange,{opacity:highlight(2)});
  path(`M ${ox} ${oy} L ${ox+radius} ${oy} A ${radius} ${radius} 0 0 0 ${cx} ${cy} Z`,{fill:fills[1],stroke:colors.green,opacity:highlight(1)});
  poly([[ox,oy],[ox+radius,oy],[cx,cy]],fills[0],colors.blue,{opacity:highlight(0)});
  plot(series(a=>[ox+radius*Math.cos(a),oy-radius*Math.sin(a)],0,pi/2),colors.ink);
  handle("angle",cx,cy,[-.0025,-.006]);
  ["内三角形","扇形","外三角形"].forEach((name,i)=>{
    rect(353,98+i*65,220*area[i]/max,24,fills[i],{opacity:highlight(i)});
    label(360,91+i*65,name+"  "+f(area[i],3));
  });
  center(208,314,`θ = ${f(angle)} rad`);
  note(`cos θ = ${f(Math.cos(angle),4)}  ≤  sin θ / θ = ${f(Math.sin(angle)/angle,4)}  ≤  1`);
}
function tetrahedron({slice,orbit,flatten}) {
  const a=rad(orbit), factor=1-flatten;
  const project=([x,y,z])=>[210+108*(x*Math.cos(a)+.68*y*Math.sin(a)),236+40*(-x*Math.sin(a)+.68*y*Math.cos(a))-37*z*factor];
  const [o,x,y,z]=[[0,0,0],[1,0,0],[0,2,0],[0,0,4]].map(project);
  poly([o,x,y],"#d9e9e4",colors.green);
  poly([o,x,z],"#bad9e8",colors.blue,{opacity:.76});
  poly([o,y,z],"#e2d8f0",colors.lilac,{opacity:.64});
  poly([x,y,z],"#bee1dd",colors.blue,{opacity:.64});
  const b=2-2*slice, h=4-4*slice;
  poly([[slice,0,0],[slice,b,0],[slice,0,h]].map(project),"#e7a75f",colors.orange,{opacity:.76});
  const strip=project([slice,b/2,0]);
  handle("slice",strip[0],strip[1],[.006,0]);
  poly([[410,265],[580,265],[410,123]],"#d9e9e4",colors.green);
  line(410+170*slice,265,410+170*slice,123+142*slice,colors.orange,{"stroke-width":7});
  label(403,105,"在 xy 平面上的积分域");
  label(412,300,`y 上限 = ${f(b)}`);
  note(`x = ${f(slice)}　截面面积 ½ × ${f(b)} × ${f(h)} = ${f(b*h/2)}`);
}
function polar({angle,curve}) {
  let a;
  try { a=evaluateExpression(curve,{}); } catch {}
  const valid=Number.isFinite(a)&&a>=.1&&a<=4;
  if(!valid) a=2;
  const origin=[265,191], scale=31;
  const project=(r,t)=>[origin[0]+scale*r*Math.cos(t),origin[1]-scale*r*Math.sin(t)];
  const radius=t=>a*(1+Math.cos(t));
  const bound=a>=1 ? Math.acos(limit(2/a-1,-1,1)) : 0;
  const end=Math.min(bound,pi/2);
  const t=rad(angle);
  line(95,191,598,191,colors.grid);
  line(265,38,265,335,colors.grid);
  if (end>0) poly([...series(q=>project(radius(q),q),0,end),...series(q=>project(2,q),end,0)],"#cbe7da",colors.green);
  plot(series(q=>project(2,q),0,2*pi),colors.blue);
  plot(series(q=>project(radius(q),q),0,2*pi),colors.lilac);
  const [x,y]=project(radius(t),t);
  line(...project(2,t),x,y,colors.orange,{"stroke-width":6});
  circle(x,y,5,colors.orange);
  handle("angle",x,y,[-.25,-.4]);
  label(420,235,"蓝线　r = 2",{fill:colors.blue});
  label(420,262,"紫线　r = a(1 + cos θ)",{fill:colors.lilac});
  label(420,291,"绿色　第一象限积分域",{fill:colors.green});
  note(valid?`θ = ${angle}°　外边界 r = ${f(radius(t))}　积分域 θ 上限 ${f(end*180/pi,1)}°`:"请输入 0.1 至 4 的数值或算式，例如 3/2。");
}
function pressure({strips,sample,width}) {
  const n=strips,x=sample/12,top=70,bottom=319,height=bottom-top;
  const half=t=>(48+width*58)*(1-.32*t);
  const y=t=>top+height*t;
  const force=t=>62.4*(2+3*t)*2*half(t)/43;
  const midpoint=Array.from({length:n},(_,k)=>force((k+.5)/n)).reduce((a,b)=>a+b,0)*3/n;
  const k=Math.min(n-1,Math.floor(x*n));
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n;
    poly([[205-half(a),y(a)],[205+half(a),y(a)],[205+half(b),y(b)],[205-half(b),y(b)]],
      i===k?"#f1c792":i%2?"#bbd9e6":"#d9eaf0",colors.paper);
  }
  arrow(83,top,83,bottom,colors.blue);
  label(47,51,"水深");
  for(const a of [.12,.35,.6,.85]) arrow(205+half(a)+7,y(a),240+half(a)+a*53,y(a),colors.blue);
  handle("sample",151,y(x),[0,12/height]);
  line(416,320,595,320,colors.quiet);
  line(416,320,416,67,colors.quiet);
  const ymax=force(1)*1.2;
  for(let i=0;i<n;i++) rect(417+i*171/n,320-232*force((i+.5)/n)/ymax,170/n,232*force((i+.5)/n)/ymax,i===k?"#e6a24f":"#cbe2d8");
  plot(series(t=>[417+171*t,320-232*force(t)/ymax],0,1),colors.green);
  label(434,53,"单位深度的力");
  note(`采样深度 ${f(2+3*x)} ft　${n} 条中点求和 ≈ ${f(midpoint,0)} lbf`);
}
function cross({angle,length,swap}) {
  const a=rad(angle), l=length;
  const project=([x,y,z])=>[264+100*x+47*y,204+29*x-46*y-54*z];
  const o=project([0,0,0]), u=project([1.4,0,0]), w=[l*Math.cos(a),l*Math.sin(a),0], v=project(w);
  const normal=1.4*l*Math.sin(a)*(swap?-1:1), to=project([0,0,normal]), reverse=project([0,0,-normal]);
  const plane=[[-1.8,-1.5,0],[2.6,-1.5,0],[2.6,1.8,0],[-1.8,1.8,0]].map(project);
  poly(plane,"#ecf3f1",colors.grid);
  arrow(...project([-1.6,0,0]),...project([2.5,0,0]),colors.quiet);
  arrow(...project([0,-1.7,0]),...project([0,2.2,0]),colors.quiet);
  line(...project([0,0,-2.6]),...project([0,0,2.6]),colors.quiet);
  poly([o,u,project([w[0]+1.4,w[1],0]),v],"#f3d1a6",colors.orange,{opacity:.72});
  arrow(...o,...u,colors.blue);
  arrow(...o,...v,colors.orange);
  if(Math.abs(normal)>.015){
    arrow(...o,...to,colors.lilac);
    line(...o,...reverse,colors.lilac,{"stroke-dasharray":"5 5"});
  }
  label(u[0]+12,u[1],"u",{fill:colors.blue});
  label(v[0]+22,v[1]+4,"v",{fill:colors.orange});
  if(Math.abs(normal)>.18) label(to[0]+13,to[1],swap?"v × u":"u × v",{fill:colors.lilac});
  handle("angle",...v,[-.27,-.45]);
  note(`θ = ${angle}°　面积 |${swap?"v × u":"u × v"}| = ${f(Math.abs(normal))}　z 分量 ${f(normal)}`);
}
