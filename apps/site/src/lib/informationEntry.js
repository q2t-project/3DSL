(()=>{
'use strict';
const root=document.querySelector("[data-information-entry]"); if(!root)return;
const $=q=>root.querySelector(q), $all=q=>Array.from(root.querySelectorAll(q));
const doc=JSON.parse($('#entry-source').textContent),cv=$('canvas'),ctx=cv.getContext('2d'),plane=document.createElement('canvas'),paint=plane.getContext('2d');
// 26122004: only the reading choices live here. Geometry, text and direction come from the model.
const terms={
 difference:'d64c105f-e8b6-5b11-9f54-d8d2ed894f3f',
 trace:'ecf57751-24af-5a3d-8c07-0d7c3681b673',
 loss:'19be1be7-e16f-5e0b-969e-8d1499db2236',
 record:'47faa901-4745-54b1-966d-f1603029c51a'
};
const {difference,trace,loss,record}=terms;
const notes=new Map([
 [difference,'差異とは、二つの状態を比べたときの違い。違いが生じても、あとから見つけられるとは限らない。'],
 [trace,'痕跡とは、出来事が過ぎたあとにも残る違い。誰かが読み取る前から、痕跡はありうる。'],
 [loss,'消えたのは痕跡。過去に起きたことまで消えるわけではない。'],
 [record,'一次記録は、痕跡を最初に記したもの。何が残るかは、どこを、いつ、どんな方法で記録したかによる。']
]);
const points=doc.points,ids=new Map(points.map((p,i)=>[p.meta.uuid,i]));
const lines=doc.lines.map(l=>{
 const u=l.appearance,v=l.signification;
 const ends=[ids.get(u.end_a.ref),ids.get(u.end_b.ref)];
 if(v.sense==='b_to_a')ends.reverse();
 return {u,ends,cap:v.caption};
});
// Resolve UUIDs once. Array indices below are local to this projection.
const byLine=new Map(doc.lines.map((l,i)=>[l.meta.uuid,i]));
const leaves=byLine.get('478eaee8-4ade-5417-a201-4d1ed54085ff');
const fades=byLine.get('38b0098b-452e-5728-95df-abf479236edc');
const writes=byLine.get('1daf59e8-7ead-5ea8-8e40-27eb1a842b4a');
// Paint order and the path followed by the light are intentionally different.
const coreLines=[leaves,fades,writes],sequence=[leaves,writes,fades];
const spots=Object.values(terms).map(id=>ids.get(id));
const buttons=$all('.term').map(b=>[b,ids.get(terms[b.dataset.term])]);
// Keep the static entry if a required reference is missing or ambiguous.
if(ids.size!==points.length||byLine.size!==lines.length||spots.includes(undefined)||
   coreLines.includes(undefined)||lines.some(l=>l.ends.includes(undefined))||
   buttons.some(([,i])=>!spots.includes(i)))return;
const overviewOrder=[
 difference,record,
 '9ca56f16-1783-52fe-b022-e0377da76395', // 次の問い
 'efe2062e-6057-5546-b32b-ebfa0e043c0e', // 結果
 'd3e979fd-0751-5090-928c-826b9e7d7b59', // 問い
 'ccf70387-e0df-5d39-addf-a21b9771db4b', // 次の記録
 '2910f262-f265-518a-9a83-b70a81b52ba4', // 実行
 'a0521f9c-f1bd-5fbf-85e9-37888df15b53', // 選択
 '9ff01dac-e5f3-5a1c-b35f-ac48ff86937b', // 取得条件
 'bc0eb431-4a98-5d8a-b398-fee4dfa7d29f', // 再検討
 '1f46ac8f-b7e7-5d1d-98c6-8d17dd937c37', // 価値再考
 '7ab58449-ea36-51ca-a2e9-b83ff9328b13', // 照合
 '1ca1be00-fa2b-550b-b7b9-54cba787fc58', // 方針再考
 '4d82b21c-8649-5989-821b-36081d2cd388', // 自動作動
 '44f57f09-8b92-596a-b3b8-1dd2b7cc0154', // 要約
 '42c070a9-dcc1-58e3-80db-3b11be810e6e', // 実績
 'b8a822fe-02fc-57b6-895a-04451ff3ef16', // 目的
 '6cbf04ec-6454-5c47-904c-b81ab70df955', // 乙の解釈
 '65655b1a-952e-5817-a9da-c04e58396674', // 本人評価
 trace,loss
].map(id=>ids.get(id)).filter(i=>i!==undefined);
const nodeText=points.map(p=>p.appearance.marker.text);
const add=(u,v)=>u.map((x,i)=>x+v[i]), mul=(u,v)=>u.map(x=>x*v), sub=(u,v)=>add(u,mul(v,-1)),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let w,h,pix,angle=.733,overview=false,selected=-1,hits=[],routes=[],run=0,drag=null,zoomAnim=0,blend=0;
let initialObserver=null;
const mode=$('#entry-motion'),scope=$('#entry-scope'),zoom=$('#entry-zoom');
const ico=k=>'<svg class="icon" aria-hidden="true"><use href="#entry-'+k+'"/></svg>';
function activeLines(){return sequence.filter(i=>selected<0||lines[i].ends.includes(selected))}
function render(){
 if(!w||!h)return;
 const c=paint, ca=Math.cos(angle),sa=Math.sin(angle),cb=Math.cos(.535),sb=Math.sin(.535);
 const unit=([x,y,z])=>[-ca*x+sa*y,sb*(sa*x+ca*y)-cb*z];
 const projected=points.map(p=>unit(p.appearance.position));
 const box=ps=>[0,1].map(i=>{const vs=ps.map(p=>p[i]);return [Math.min(...vs),Math.max(...vs)]});
 const bounds=box(projected),center=bounds.map(p=>(p[0]+p[1])/2),extent=bounds.map(p=>p[1]-p[0]);
 const far=Math.min((w-58)/(extent[0]+45),(h-50)/(extent[1]+45)),close=Math.min(w/210,h/242,3.55);
 const s=close*Math.pow(far/close,blend),origin=add(mul(add(projected[ids.get(trace)],unit([0,0,39])),1-blend),mul(center,blend));
 const xy=projected.map(p=>add([w*.5,h*.5],mul(sub(p,origin),s)));
 hits=[];routes=[];
 c.setTransform(pix,0,0,pix,0,0);c.fillStyle='black';c.fillRect(0,0,w+1,h+1);
 const active=activeLines();
 const focus=new Set(active.flatMap(i=>lines[i].ends));
 function axes(t){return [unit(cross(t.pose.up,t.pose.front)),unit(mul(t.pose.up,-1))]}
 const anchors=new Set(),occupied=[];
 if(blend>.63){
  for(const i of [selected,...overviewOrder]){
   if(i<0||anchors.has(i))continue;
   const dim=Math.max(14,Math.min(20,w*.043));
   const [x,y]=xy[i],a=dim*nodeText[i].content.length*.5*ca+2,b=dim*.5*cb+(a-2)*sb*sa/ca+2;
   if(i!==selected&&i!==ids.get(difference)&&occupied.some(o=>Math.abs(o.x-x)<a+o.a&&Math.abs(o.y-y)<b+o.b))continue;
   if(x-a<1||x+a>w-1||y-b<0||y+b>h)continue;
   occupied.push({x,y,a,b});anchors.add(i)
  }
 }
 const dims=nodeText.map((t,i)=>{
  const spot=spots.includes(i);
  if(blend>.63)return {show:anchors.has(i),z:Math.max(14,Math.min(20,w*.043)),spot};
  const show=spot||(t.size>8||s>.94);
  const z=spot?Math.max(blend>.95?9:0,Math.min(50,s*(t.size===8?14.2:17.8))):Math.min(26,Math.max(11,t.size*s*.81));
  return {show,z,spot}
 });
 function space(i,v){
  const {show,z}=dims[i];if(!show)return 3;
  const t=nodeText[i],[ex,ey]=axes(t),det=ex[0]*ey[1]-ex[1]*ey[0];
  const a=(v[0]*ey[1]-v[1]*ey[0])/det,b=(ex[0]*v[1]-ex[1]*v[0])/det;
  return Math.min(t.content.length*z*.53/Math.abs(a||.0001),z*.62/Math.abs(b||.0001))+3
 }
 function word(t,txt,pos,size,vertical,alpha){
  const [ex,ey]=axes(t);c.save();c.translate(...pos);c.transform(...ex,...ey,0,0);c.scale(size/40,size/40);
  c.globalAlpha=alpha;c.textAlign='center';c.textBaseline='middle';
  c.font=vertical?'400 40px "Noto Serif JP",serif':'700 40px "Noto Sans CJK JP",sans-serif';c.fillStyle=t.color;c.lineJoin='round';c.lineWidth=4;c.strokeStyle='#000';
  [...txt].forEach((v,j)=>{let off=(j-(txt.length-1)/2)*41,x=vertical?30:off,y=vertical?off:0;c.strokeText(v,x,y);c.fillText(v,x,y)});
  c.restore();
 }
 function edge(i){
  const {u,ends:[m,n],cap}=lines[i],A=xy[m],B=xy[n],d=sub(B,A),length=Math.hypot(...d);
  if(length<1)return;
  const bold=active.includes(i),core=coreLines.includes(i),dir=mul(d,1/length),side=[-dir[1],dir[0]];
  const x=add(A,mul(dir,Math.min(length*.32,space(m,dir)))),y=sub(B,mul(dir,Math.min(length*.32,space(n,dir))));
  if(core)routes[i]=[x,y,u.color];
  const head=Math.min(Math.hypot(...sub(x,y))*.22,Math.max(3,Math.min(10,5*s))),back=sub(y,mul(dir,head)),wing=mul(side,head*.41);
  c.save();c.globalAlpha=bold?1:core?.43:.235+.39*blend;c.strokeStyle=u.color;c.fillStyle=u.color;c.lineWidth=bold?Math.min(2.2,Math.max(1.45,s*.9)):Math.min(1.35,Math.max(.8,s*.78));
  c.beginPath();c.moveTo(...x);c.lineTo(...back);c.stroke();
  c.beginPath();c.moveTo(...y);c.lineTo(...add(back,wing));c.lineTo(...sub(back,wing));c.closePath();c.fill();c.restore();
  if(core&&blend<.32)word(u.caption_text,cap,mul(add(x,y),.5),Math.min(23,Math.max(14,8.8*s)),true,(1-blend/.32)*(bold?1:.44));
 }
 for(let i=0;i<lines.length;i++)if(!coreLines.includes(i))edge(i);
 coreLines.forEach(edge);
 function node(i){
  const pos=xy[i],t=nodeText[i],{z,spot,show}=dims[i];
  if(spot&&show)hits.push({i,pos,r:Math.max(19,z*.67),wide:Math.max(21,z*ca*t.content.length*.55)});
  const alpha=spot?focus.has(i)?1:.57:blend>.63?(show?.95:.58):.29+blend*.43;
  if(!show){c.fillStyle=t.color;c.globalAlpha=alpha;c.beginPath();c.arc(...pos,1.6,0,Math.PI*2);c.fill();c.globalAlpha=1;return}
  if(selected===i){c.save();c.translate(...pos);c.transform(...axes(t)[0],...axes(t)[1],0,0);c.fillStyle=t.color+'26';const l=z*(t.content.length+.31);c.fillRect(-l/2,-z*.59,l,z*1.18);c.restore()}
  word(t,t.content,pos,z,false,alpha);
 }
 for(let i=points.length-1;i>=0;i--)if(!spots.includes(i))node(i);
 for(let i=spots.length-1;i>=0;i--)node(spots[i]);
 frame();
}
function frame(beam=null){
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(plane,0,0);
 if(!beam||!routes[beam.i])return;
 let [start,end,rgb]=routes[beam.i],t=beam.t,F=add(start,mul(sub(end,start),t)),size=blend>.6?2:3;
 ctx.setTransform(pix,0,0,pix,0,0);ctx.save();ctx.globalAlpha=Math.min(1,t*9,(1-t)*9);
 const halo=ctx.createRadialGradient(...F,0,...F,5*size);halo.addColorStop(0,rgb+'de');halo.addColorStop(1,rgb+'00');
 ctx.fillStyle=halo;ctx.fillRect(F[0]-5*size,F[1]-5*size,10*size,10*size);ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(...F,size,0,Math.PI*2);ctx.fill();ctx.restore();
}
function resize(){let r=cv.getBoundingClientRect();w=r.width;h=r.height;pix=Math.min(devicePixelRatio||1,3);if(w<1||h<1)return;
 cv.width=plane.width=Math.round(w*pix);cv.height=plane.height=Math.round(h*pix);render()}
function stop(){
 initialObserver?.disconnect();initialObserver=null;
 if(run){cancelAnimationFrame(run);run=0;frame()}
 mode.innerHTML=ico('replay')+'線をたどる';
}
function play(){
 initialObserver?.disconnect();initialObserver=null;
 if(run){stop();return}
 const seq=activeLines();const start=performance.now(),unit=1130;
 mode.innerHTML=ico('pause')+'光を止める';
 function draw(now){let q=Math.max(0,(now-start)/unit);if(q>=seq.length||document.hidden){stop();return}
 const u=q-Math.floor(q);frame(u>.9?null:{i:seq[Math.floor(q)],t:u/.9});run=requestAnimationFrame(draw)}
 run=requestAnimationFrame(draw);
}
function choose(i){
 stop();selected=selected===i?-1:i;
 buttons.forEach(([b,index])=>b.setAttribute('aria-pressed',String(index===selected)));
 scope.textContent=selected>=0?nodeText[selected].content:(overview?'全景':'痕跡の分岐');
 const explanation=$('#entry-explain');explanation.hidden=selected<0;explanation.textContent=notes.get(points[selected]?.meta.uuid)||'';
 render();
}
function whole(){
 stop();if(zoomAnim)cancelAnimationFrame(zoomAnim);
 overview=!overview;scope.textContent=overview?'全景':'痕跡の分岐';zoom.innerHTML=ico('bigger')+(overview?'分岐に寄る':'全景');
 let prev=blend,dest=+overview,start=performance.now();
 function change(now){let t=reduced.matches?1:Math.max(0,Math.min(1,(now-start)/500));blend=prev+(dest-prev)*t*t*(3-2*t);render();zoomAnim=t===1?0:requestAnimationFrame(change)}
 zoomAnim=requestAnimationFrame(change)
}
function target(e){const r=cv.getBoundingClientRect(),v=[e.clientX-r.left,e.clientY-r.top];
 let z=hits.map(({i,pos,r,wide})=>({i,dis:Math.hypot((pos[0]-v[0])/wide,(pos[1]-v[1])/r)})).sort((a,b)=>a.dis-b.dis)[0];
 return z&&z.dis<1.15?z.i:-1;
}
cv.addEventListener('pointerdown',e=>{stop();if(e.isPrimary)cv.setPointerCapture(e.pointerId);if(e.isPrimary)drag=[e.clientX,e.clientY,angle];});
cv.addEventListener('pointermove',e=>{
 if(drag&&e.isPrimary){let dx=e.clientX-drag[0];if(Math.abs(dx)>5){angle=Math.max(.43,Math.min(1.04,drag[2]+dx*.003));render()}}
 else if(e.pointerType==='mouse')cv.style.cursor=target(e)>=0?'pointer':'ew-resize'
});
cv.addEventListener('pointerup',e=>{if(e.isPrimary&&drag){if(Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<8){const i=target(e);if(i>=0)choose(i);else if(selected>=0)choose(selected)}drag=null}});
cv.addEventListener('pointercancel',()=>drag=null);
window.addEventListener('pointerup',()=>drag=null);
mode.onclick=play;zoom.onclick=whole;
buttons.forEach(([b,i])=>{b.dataset.originalId=terms[b.dataset.term];b.disabled=false;b.setAttribute('aria-pressed','false');b.onclick=()=>choose(i)});
$('#entry-help').onclick=()=>{stop();$('dialog').showModal()};$('#entry-close').onclick=()=>$('dialog').close();
document.addEventListener('visibilitychange',stop);
reduced.addEventListener?.('change',stop);
addEventListener('wheel',()=>{if(run)stop()},{passive:true});addEventListener('touchmove',()=>{if(run)stop()},{passive:true});
resize();root.classList.add('ready');new ResizeObserver(resize).observe(cv);document.fonts.ready.then(render);
if(!reduced.matches&&!document.hidden&&!location.hash){
  initialObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){initialObserver?.disconnect();initialObserver=null;if(!reduced.matches&&!document.hidden)play();}},{threshold:.55});initialObserver.observe(cv);
}
addEventListener('pagehide',stop);
})();
