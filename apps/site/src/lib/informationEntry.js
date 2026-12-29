(()=>{
'use strict';
const root=document.querySelector("[data-information-entry]"); if(!root)return;
const $=q=>root.querySelector(q), $all=q=>Array.from(root.querySelectorAll(q));
const doc=JSON.parse($('#entry-source').textContent),cv=$('canvas'),ctx=cv.getContext('2d'),plane=document.createElement('canvas'),paint=plane.getContext('2d');
const points=doc.points,ids=new Map(points.map((p,i)=>[p.meta.uuid,i])),lines=doc.lines.map(l=>{
 const u=l.appearance,v=l.signification;
 const ends=[ids.get(u.end_a.ref),ids.get(u.end_b.ref)];
 if(v.sense==='b_to_a')ends.reverse();
 return {u,ends,cap:v.caption};
});
const nodeText=points.map(p=>p.appearance.marker.text);
const notes=[
 '差異とは、二つの状態を比べたときの違い。違いが生じても、あとから見つけられるとは限らない。',
 '痕跡とは、出来事が過ぎたあとにも残る違い。誰かが読み取る前から、痕跡はありうる。',
 '消えたのは痕跡。過去に起きたことまで消えるわけではない。',
 '一次記録は、痕跡を最初に記したもの。何が残るかは、どこを、いつ、どんな方法で記録したかによる。'
];
const add=(u,v)=>u.map((x,i)=>x+v[i]), mul=(u,v)=>u.map(x=>x*v), sub=(u,v)=>add(u,mul(v,-1)),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let w,h,pix,angle=.733,overview=false,selected=-1,hits=[],routes=[],run=0,drag=null,zoomAnim=0,blend=0;
let initialObserver=null;
const mode=$('#entry-motion'),scope=$('#entry-scope'),zoom=$('#entry-zoom');
const ico=k=>'<svg class="icon" aria-hidden="true"><use href="#entry-'+k+'"/></svg>';
function render(){
 if(!w||!h)return;
 const c=paint, ca=Math.cos(angle),sa=Math.sin(angle),cb=Math.cos(.535),sb=Math.sin(.535);
 const unit=([x,y,z])=>[-ca*x+sa*y,sb*(sa*x+ca*y)-cb*z];
 const projected=points.map(p=>unit(p.appearance.position));
 const box=ps=>[0,1].map(i=>{const vs=ps.map(p=>p[i]);return [Math.min(...vs),Math.max(...vs)]});
 const bounds=box(projected),center=bounds.map(p=>(p[0]+p[1])/2),extent=bounds.map(p=>p[1]-p[0]);
 const far=Math.min((w-58)/(extent[0]+45),(h-50)/(extent[1]+45)),close=Math.min(w/210,h/242,3.55);
 const s=close*Math.pow(far/close,blend),origin=add(mul(add(projected[1],unit([0,0,39])),1-blend),mul(center,blend));
 const xy=projected.map(p=>add([w*.5,h*.5],mul(sub(p,origin),s)));
 hits=[];routes=[];
 c.setTransform(pix,0,0,pix,0,0);c.fillStyle='black';c.fillRect(0,0,w+1,h+1);
 const active=selected<0?[0,1,2]:[ [0],[0,1,2],[1],[2] ][selected];
 const focus=new Set(active.flatMap(i=>lines[i].ends));
 function axes(t){return [unit(cross(t.pose.up,t.pose.front)),unit(mul(t.pose.up,-1))]}
 const anchors=new Set(),occupied=[];
 if(blend>.63){
  for(const i of [selected,0,3,49,26,17,60,25,21,4,65,48,15,46,69,7,30,19,9,38,1,2]){
   if(i<0||anchors.has(i))continue;
   const dim=Math.max(14,Math.min(20,w*.043));
   const [x,y]=xy[i],a=dim*nodeText[i].content.length*.5*ca+2,b=dim*.5*cb+(a-2)*sb*sa/ca+2;
   if(i!==selected&&i!==0&&occupied.some(o=>Math.abs(o.x-x)<a+o.a&&Math.abs(o.y-y)<b+o.b))continue;
   if(x-a<1||x+a>w-1||y-b<0||y+b>h)continue;
   occupied.push({x,y,a,b});anchors.add(i)
  }
 }
 const dims=nodeText.map((t,i)=>{
  const spot=i<4;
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
  const bold=active.includes(i),core=i<3,dir=mul(d,1/length),side=[-dir[1],dir[0]];
  const x=add(A,mul(dir,Math.min(length*.32,space(m,dir)))),y=sub(B,mul(dir,Math.min(length*.32,space(n,dir))));
  if(core)routes[i]=[x,y,u.color];
  const head=Math.min(Math.hypot(...sub(x,y))*.22,Math.max(3,Math.min(10,5*s))),back=sub(y,mul(dir,head)),wing=mul(side,head*.41);
  c.save();c.globalAlpha=bold?1:core?.43:.235+.39*blend;c.strokeStyle=u.color;c.fillStyle=u.color;c.lineWidth=bold?Math.min(2.2,Math.max(1.45,s*.9)):Math.min(1.35,Math.max(.8,s*.78));
  c.beginPath();c.moveTo(...x);c.lineTo(...back);c.stroke();
  c.beginPath();c.moveTo(...y);c.lineTo(...add(back,wing));c.lineTo(...sub(back,wing));c.closePath();c.fill();c.restore();
  if(core&&blend<.32)word(u.caption_text,cap,mul(add(x,y),.5),Math.min(23,Math.max(14,8.8*s)),true,(1-blend/.32)*(bold?1:.44));
 }
 for(let i=3;i<lines.length;i++)edge(i);
 for(let i=0;i<3;i++)edge(i);
 function node(i){
  const pos=xy[i],t=nodeText[i],{z,spot,show}=dims[i];
  if(spot&&show)hits.push({i,pos,r:Math.max(19,z*.67),wide:Math.max(21,z*ca*t.content.length*.55)});
  const alpha=spot?focus.has(i)?1:.57:blend>.63?(show?.95:.58):.29+blend*.43;
  if(!show){c.fillStyle=t.color;c.globalAlpha=alpha;c.beginPath();c.arc(...pos,1.6,0,Math.PI*2);c.fill();c.globalAlpha=1;return}
  if(selected===i){c.save();c.translate(...pos);c.transform(...axes(t)[0],...axes(t)[1],0,0);c.fillStyle=t.color+'26';const l=z*(t.content.length+.31);c.fillRect(-l/2,-z*.59,l,z*1.18);c.restore()}
  word(t,t.content,pos,z,false,alpha);
 }
 for(let i=points.length-1;i>=0;i--) node(i);
 frame();
}
function frame(beam=null){
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(plane,0,0);
 if(!beam)return;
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
 const seq=selected===0?[0]:selected===2?[1]:selected===3?[2]:[0,2,1];const start=performance.now(),unit=1130;
 mode.innerHTML=ico('pause')+'光を止める';
 function draw(now){let q=Math.max(0,(now-start)/unit);if(q>=seq.length||document.hidden){stop();return}
 const u=q-Math.floor(q);frame(u>.9?null:{i:seq[Math.floor(q)],t:u/.9});run=requestAnimationFrame(draw)}
 run=requestAnimationFrame(draw);
}
function choose(i){
 stop();selected=selected===i?-1:i;
 $all('.term').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.i)===selected)));
 scope.textContent=selected>=0?nodeText[selected].content:(overview?'全景':'痕跡の分岐');
 const explanation=$('#entry-explain');explanation.hidden=selected<0;explanation.textContent=notes[selected]||'';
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
$all('.term').forEach(b=>{b.disabled=false;b.setAttribute('aria-pressed','false');b.onclick=()=>choose(Number(b.dataset.i))});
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
