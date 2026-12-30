// Home walkthrough. Source coordinates, poses and captions are projected at
// build time from the same pinned atlas the standard Viewer below reads.
const $ = id => document.getElementById(id);
const model = JSON.parse($('map').dataset.atlas);

const TAU=Math.PI*2,clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x)),mix=(a,b,f)=>a+(b-a)*f;
const ease=x=>x*x*(3-2*x);
const add=(v,u)=>v.map((x,i)=>x+u[i]),mul=(v,t)=>v.map(x=>x*t),sub=(v,u)=>v.map((x,i)=>x-u[i]);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],dot=(a,b)=>a.reduce((sum,n,i)=>sum+n*b[i],0);
const {points:points,lines:lines,planes:planes}=model;
const origins=points.map(p=>p[0]);
const closeUp=[320,512,22,.46,.77,199],still=[288,540,9,.67,.725,120];
const scenes=[
 {name:'構造',heading:'知識は構造をなし、',description:'構造をなすのは、概念とその関係。「関係」から二本の線が分かれる。',focus:[73,75,76,77],view:closeUp},
 {name:'言葉',heading:'言葉は順序を要す。',description:'「関係には、階層と連関がある。」口にするとき、どちらかが先になる。',focus:[76,77],view:closeUp},
 {name:'空間',heading:'空間に留めた構造が、',description:'「連関」を読んでいるあいだも、「階層」へ伸びる線はそこにある。',focus:[76,77],view:still},
 {name:'時間',heading:'受け手の時間を解き放つ。',description:'連関から、階層へ。再び、連関へ。読む順も、立ち止まる時間も、自分で。',focus:[76,77],view:still}
].map(s=>({...s,ids:[78,79,80,81,82,83],refs:[73,74,75,76,77]}));
const wider=[
 {name:'読解',heading:'全体と部分の往復',ids:[35,37,38,39,40,41],refs:[34,35,36,37,38,97,98,99,100,116],focus:[34,37,38,35],description:'全体を見て、気になる部分に寄る。全体に戻ると、同じ図に別のつながりが見えてきます。',view:[-59,552,119,.112,.787,362]},
 {name:'共有',heading:'読み手どうしの共通参照',ids:[45,44,43],refs:[40,41,42,43,44,45,46,47,48,49,50,51],focus:[41,42],description:'同じ線を指しても、読み方は人それぞれ。線に解釈を書き添えれば、違いを比べられます。',view:[82,666,250,.25,.83,415]},
 {name:'全景',heading:'三つの伝え方を見渡す',ids:[0,25,55,15,45,68],refs:[14,42,62,96,117],focus:[96,117],description:'文章から読み取る「従来」、同じ図を参照する「3DSL」、知を共同で育てる「将来構想」を比べます。',view:[49,552,170,1.04,.55,1710]}
];
const black='#000',light='#e5fff9',accent='#72D4C4';

const chunkColors={};
function rgba(hex,opacity){
 let rgb=chunkColors[hex];
 if(!rgb){let n=parseInt(hex.slice(1),16);rgb=chunkColors[hex]=[(n>>16)&255,(n>>8)&255,n&255].join(',')}
 return 'rgba('+rgb+','+clamp(opacity)+')'
}
function composeCam(a,b,t,arc=1){
 let p=a.map((v,i)=>mix(v,b[i],t));
 const span=Math.hypot(...sub(a,b).slice(0,3));
 const zoom=Math.exp(mix(Math.log(a[5]),Math.log(b[5]),t));
 p[5]=zoom+Math.max(0,span*.94-Math.min(a[5],b[5])*.38)*Math.sin(t*Math.PI)*arc;
 return p
}
function toneView(view){
 const [x,y,z,u,v,s]=view,mu=clamp(s,85,4000);
 return [x,y,z,u,clamp(v,-1.42,1.42),mu]
}
// Orthographic projection. Text shares the pose and projection of its point or line.
function projection(view,W,H){
 const [x,y,z,u,v,span]=view;
 const X=[-Math.cos(u),Math.sin(u),0],Y=[Math.sin(u)*Math.sin(v),Math.cos(u)*Math.sin(v),-Math.cos(v)],Z=[Math.sin(u)*Math.cos(v),Math.cos(u)*Math.cos(v),Math.sin(v)];
 const scale=Math.min(W,H/.728)/span;
 const offset=[x,y,z],vec=p=>[dot(X,p)*scale,dot(Y,p)*scale];
 const pos=p=>add([W/2,H/2],vec(sub(p,offset)));
 const shift=(dx,dy)=>add(mul(X,dx/scale),mul(Y,dy/scale));
 return {X,Y,Z,scale,vec,pos,shift,offset};
}
function renderModel(ctx,W,H,view,sceneNo,sel=null,pulse=0,override=null){
 const cam=projection(view,W,H),{Z,scale:S,vec,pos}=cam;
 const unit=clamp(Math.min(W,H/.728)/370,.8,1.6);
 const Q=origins.map(pos),room=view[5];
 const scene=override?{...override,focus:override.focus||override.refs}:scenes[sceneNo],front=new Set(scene.ids),rel=new Set(scene.refs),emph=new Set(scene.focus);
 const pickedPoint=sel&&sel.kind==='p'?sel.id:-1,pickedLine=sel&&sel.kind==='l'?sel.id:-1;
 let target=new Set(),selected=new Set();
 if(pickedPoint>=0){
    target.add(pickedPoint);
    lines.forEach(([a,b],i)=>{if(a===pickedPoint||b===pickedPoint){selected.add(i);target.add(a);target.add(b)}})
 }
 if(pickedLine>=0){selected.add(pickedLine);target.add(lines[pickedLine][0]);target.add(lines[pickedLine][1])}
 const hits=[],occupied=[];
 const signals=new Map(),litNodes=new Map();
 if(pulse&&!sel){
   for(const [id,t] of pulse){
     signals.set(id,t);
     const [a,b]=lines[id];
     const src=clamp(1.15-t*1.35),dest=clamp((t-.35)*1.8);
     litNodes.set(a,Math.max(src,litNodes.get(a)||0));
     litNodes.set(b,Math.max(dest,litNodes.get(b)||0))
   }
 }
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.globalAlpha=1;ctx.fillStyle=black;ctx.fillRect(0,0,W,H);
 const path=xy=>{ctx.beginPath();xy.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))};
 const poly=(xy,fill)=>{path(xy);ctx.closePath();ctx.fillStyle=fill;ctx.fill()};
 const seg=(a,b,c,n,d=[])=>{ctx.strokeStyle=c;ctx.lineWidth=n;ctx.setLineDash(d);path([a,b]);ctx.stroke();if(d.length)ctx.setLineDash([])};
 const circle=(p,r,c,stroke=0)=>{ctx.beginPath();ctx.arc(p[0],p[1],r,0,TAU);if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=c;ctx.stroke()}else{ctx.fillStyle=c;ctx.fill()}};
 const inside=([x,y],e=1)=>x>=-e&&x<W+e&&y>=-e&&y<H+e;
 const overview=clamp((room-640)/675);
 function grid(){
   if(room>540||sceneNo>3||Math.abs(Z[2])<.14)return;
   const alpha=clamp((540-room)/240);
   const s=16,origin=[320,512,0];
   for(let n=-12;n<=12;n++){
     const a=mul([1,0,0],n*s),b=mul([0,1,0],n*s);
     const color=rgba(accent,(n%4?.086:.158)*alpha);
     seg(pos(add(add(origin,a),[0,-176,0])),pos(add(add(origin,a),[0,176,0])),color,.65);
     seg(pos(add(add(origin,b),[-176,0,0])),pos(add(add(origin,b),[176,0,0])),color,.65);
   }
   const g=ctx.createRadialGradient(W*.5,H*.48,H*.09,W*.5,H*.5,Math.max(W,H)*.55);
   g.addColorStop(0,'#0000');g.addColorStop(.72,'#0006');g.addColorStop(1,'#000');ctx.fillStyle=g;ctx.fillRect(0,0,W,H)
 }
 grid();
 for(const plane of planes){
   const [dx,dy]=plane.size;
   const area=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>pos(add(plane.position,[0,dx*a/2,dy*b/2])));
   poly(area,rgba(plane.color,plane.opacity*overview*1.6));
 }
 const full=sceneNo===6;
 
 function style(i){
   const on=selected.has(i),main=sel?on:signals.size?signals.has(i):emph.has(i),lit=rel.has(i),color=lines[i][3];
   const val=on?1:sel?(lit?.30:.117):main?1:lit?(signals.size?.57:.78):full?.55:mix(.19,.5,overview);
   return {main,lit,ink:rgba(color,val),v:val,col:color,on}
 }
 const rendered=[];
 function edge(i){
   let [a,b,cap,col,dash]=lines[i],A=Q[a],B=Q[b];
   if(Math.min(A[0],B[0])>W+5||Math.max(A[0],B[0])<-5||Math.min(A[1],B[1])>H+5||Math.max(A[1],B[1])<-5)return;
   let d=sub(B,A),len=Math.hypot(...d);if(len<1.5)return;
   let v=mul(d,1/len),perp=[-v[1],v[0]],st=style(i),primary=st.main;
   let weight=unit*(primary?(full?1.65:2.24):st.lit?1.35:full?.85:.82);
   const arr=Math.min(len*.20,Math.max(unit*(primary?9.8:st.lit?7.8:3.7),1));
   const tip=add(B,mul(v,-Math.min(unit*(primary?6:st.lit?4:2.2),len*.17))),end=add(tip,mul(v,-arr));
   const dots=dash?[4.2*unit,3.8*unit]:[];
   if(primary&&!full)seg(A,tip,rgba(col,.11),8.0*unit,dots);
   seg(A,end,st.ink,weight,dots);
   if(len>7)poly([tip,add(end,mul(perp,arr*.38)),sub(end,mul(perp,arr*.38))],st.ink);
   if(signals.has(i)&&len>8){
      const t=signals.get(i),to=add(A,mul(d,.025+t*.94));
      const tail=add(A,mul(d,Math.max(0,.025+(t-.26)*.94)));
      if(!dash)seg(tail,to,rgba('#d8fff9',.86),2.6*unit);
      const glow=ctx.createRadialGradient(to[0],to[1],.5,to[0],to[1],14*unit);
      glow.addColorStop(0,'#ecfff9');glow.addColorStop(.28,rgba(col,.65));glow.addColorStop(1,rgba(col,0));
      circle(to,14*unit,glow);circle(to,3.1*unit,'#f2fffd');
   }
   if(st.v>.15)rendered.push({kind:'l',id:i,a:A,b:B,important:st.lit||primary})
 }
 for(let p=0;p<3;p++)for(let i=0;i<lines.length;i++)if((signals.has(i)||selected.has(i)||(!sel&&emph.has(i))?2:rel.has(i)?1:0)===p)edge(i);
 const sorted=points.map((p,i)=>i).sort((i,j)=>dot(Z,sub(origins[i],origins[j])));
 for(const i of sorted){
   const at=Q[i],p=points[i],on=target.has(i),lit=front.has(i),uc=on||(!sel&&lit),shade=p[3]||accent;
   if(!inside(at,15)||[0,25,55].includes(i))continue;
   const r=unit*(uc?(full?3:4.6):lit?3.2:full?1.35:1.85);
   if(litNodes.has(i)){
     const amount=litNodes.get(i);
     circle(at,(13+5*amount)*unit,rgba(shade,.75*amount),1.1*unit);
     circle(at,(17+5*amount)*unit,rgba(shade,.25*amount),.8*unit);
     circle(at,(8+4*amount)*unit,rgba(shade,.25*amount))
   }
   if(uc){
     if(!full){
       const halo=ctx.createRadialGradient(at[0],at[1],.2,at[0],at[1],r*7.7);
       halo.addColorStop(0,rgba(shade,on?.43:.36));halo.addColorStop(.35,rgba(shade,.12));halo.addColorStop(1,rgba(shade,0));
       circle(at,r*7.7,halo)
     }
     circle(at,r*2.7,rgba(shade,on?.225:.12));
     circle(at,r*1.94,rgba(shade,on?.85:.52),.8*unit);
     circle(at,r*1.24,black);
   }
   if(p[6]==='box'){ctx.fillStyle=rgba(shade,uc?1:.44);ctx.fillRect(at[0]-r,at[1]-r,r*2,r*2)}
   else if(p[6]!=='none'||uc){
     circle(at,r,rgba(shade,uc?1:sel?.22:full?.81:.42));
     if(uc)circle(at,r*.51,light)
   }
   if(uc||full||p[6]!=='none')hits.push({kind:'p',id:i,at,priority:uc})
 }
 function words(txt,A,right,down,color,px,opacity,vertical,force=false,offset=0){
    const h=Math.hypot(...down)*px,l=Math.hypot(...right)*px;
    if(!txt||!inside(A,100)||opacity<.03||h<3.1||l<3.1)return null;
    const nx=right[0]*px,ny=right[1]*px,dx=down[0]*px,dy=down[1]*px;
    let size=vertical?[1,txt.length]:[Array.from(txt).reduce((n,c)=>n+(c.charCodeAt(0)<128?.64:1),0),1];
    const center=add(A,mul(down,-px*offset)),halfW=(Math.abs(nx)*size[0]+Math.abs(dx)*size[1])*.50,halfH=(Math.abs(ny)*size[0]+Math.abs(dy)*size[1])*.50;
    const [cx,cy]=center,bounds=[cx-halfW,cy-halfH,cx+halfW,cy+halfH];
    if(bounds[0]<1||bounds[1]<1||bounds[2]>W-1||bounds[3]>H-1)return null;
    if(!force&&occupied.some(t=>bounds[0]-2<t[2]&&bounds[2]+2>t[0]&&bounds[1]-2<t[3]&&bounds[3]+2>t[1]))return null;
    occupied.push(bounds);
    ctx.save();ctx.globalAlpha=opacity;
    ctx.transform(nx/56,ny/56,dx/56,dy/56,cx,cy);
    ctx.font=vertical?'500 56px "Noto Serif CJK JP",serif':'700 56px "Noto Sans CJK JP","Yu Gothic","Hiragino Sans",sans-serif';
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#000';ctx.lineWidth=9;
    function letter(k,y){ctx.strokeText(k,0,y);ctx.fillText(k,0,y)}
    if(vertical)Array.from(txt).forEach((c,j)=>letter(c,(j-(txt.length-1)/2)*56));else letter(txt,0);
    ctx.restore();return bounds
 }
 function nodeLabel(i){
    const [p,t,sz,col,fr,up]=points[i];
    if(!t||!fr||!up)return;
    let focus=target.has(i),loc=front.has(i),major=[0,25,55].includes(i),back=dot(fr,Z);
    if(back<.16)return;
    const projected=sz*S,need=loc||focus;
    if(!need&&(!full||projected<10||room>760))return;
    if(!need&&sel)return;
    const z=vec(cross(up,fr)),y=vec(mul(up,-1));
    const alpha=focus?1:sel?.68:loc?1:.53;
    const bounds=words(t,Q[i],z,y,focus||litNodes.has(i)&&litNodes.get(i)>.18?light:col,sz,alpha,false,false,major?.48:.91);
    if(bounds)hits.unshift({bounds,kind:'p',id:i,at:Q[i],priority:need})
 }
 for(let i of [...new Set([...target,...scene.ids,...(full?sorted:[])])])nodeLabel(i);
 for(let i of [...new Set([...selected,...scene.focus,...scene.refs])]){
    const [a,b,str,col,dash,fr,up,sz,cc]=lines[i];
    if(!str||dot(fr,Z)<.19||S*sz<5.3||S*sz>60)continue;
    const side=cross(up,fr),at=pos(add(mul(add(origins[a],origins[b]),.5),mul(side,sz*.625)));
    const opacity=selected.has(i)?1:sel?.36:emph.has(i)?.98:.82;
    const bounds=words(str,at,vec(side),vec(mul(up,-1)),cc,sz,opacity,true);
    if(bounds)hits.push({kind:'l',id:i,bounds,at,priority:true})
 }
 ctx.restore();return {hits,rendered,cam,Q}
}


const viewer=$('viewer'),map=$('map'),ctx=map.getContext('2d');
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
const steps=Array.from(document.querySelectorAll('.step'));
const names={
  78:'いくつもの概念と、それらを結ぶ関係を一つのまとまりとして捉えます。',
  79:'対象を区別するときの考えのまとまりです。同じ概念を別の語で表すこともあります。',
  80:'概念を指し示す言葉です。図では「語」から「概念」に向かって矢印が伸びます。',
  81:'ここでは、含む関係を「階層」、まとまりをまたぐ関係を「連関」として区別しています。',
  82:'あるものがほかのものを含むとき、その包含をたどって上位と下位を区別できます。',
  83:'異なるまとまりの間を横断するつながりです。同じ概念を、階層と連関の両面から読めます。',
  35:'同じモデルを広い範囲で表示した状態です。右側の「全体の見取り」は、その図を読んだ人の側にあります。',
  37:'図の全景を見たとき、読み手が最初に捉えたつながりです。',
  38:'読み手が、関心を持った箇所で概念の違いや関係の向きを確かめた状態です。',
  39:'部分で見つけた関係をもとに、読み手が全体を捉え直した状態です。',
  40:'注目した範囲を詳しく表示します。視点が変わっても、点や線は元の位置にあります。',
  41:'注目した部分から元の図を見渡します。図が同じでも、読み手の解釈は変わりえます。',
  43:'読み手が自分の解釈や疑問を特定の線に結びつけて残すという構想です。',
  44:'ある人の解釈を、ほかの人も参照できるようにした状態です。',
  45:'読み手どうしが同じ版の同じ箇所を示せる状態です。解釈が一致するとは限りません。',
  0:'文章を読んで、前提・結論やその間のつながりを各自が組み立てます。',
  15:'同じ資料が入手できても、そこから見つける関係には人によって差が残ります。',
  25:'概念と関係の配置を外に示し、全体と部分を行き来しながら読めるようにします。',
  55:'同じ版の箇所を指しながら、ほかの人が解釈を検討し、訂正を積み重ねていく構想です。',
  68:'共通の資料に立ち戻り、複数の人が知見を検討して共有していくという将来構想です。'
};
const verbs={
  73:'構造をつくる要素の一つが概念です。',74:'同じ語でも、文脈によってどの概念を指すかは変わります。',75:'概念どうしを結ぶ関係も、構造の一部です。',76:'この図では、含む側と含まれる側を区別して階層を示します。',77:'包含だけでは表せない、まとまりをまたぐつながりです。',
  34:'図に表示した全体を、読み手が自分なりに捉えます。',35:'部分で確かめたことを、全体の理解に戻します。',36:'局所から同じモデルの全景へ戻る表示操作です。',37:'部分に寄ると、そこにある関係を一つずつ読み分けられます。',38:'見つけた関係を全体に置き直すと、最初の見方が変わることがあります。',
  41:'一つの線に対する解釈を、ほかの人も参照できる形にする構想です。',42:'同じ一本を指すことができれば、互いの解釈を比べられます。',96:'読んだ人ごとに残る差を、関係を図に表すことで扱おうとします。',117:'同じ箇所を参照できれば、別の人が検討に参加できます。共同で知識を育てるには、その先の条件も必要です。'
};
const phaseViews=[
 {camera:[0,190,175,.70,.43,716],name:'従来',label:'前提と結論のつながりを、読者が文章から組み立てます。',ids:[0,2,15,7,9,3],refs:[4,5,6,7,8,9,10,14]},
 {camera:[0,636,174,.70,.43,716],name:'3DSL',label:'同じ構造モデルを開いて、読み手どうしが同じ点と線を指します。',ids:[25,27,28,37,39,45],refs:[29,30,31,32,33,34,35,37,38,41,42]},
 {camera:[0,1084,174,.70,.43,716],name:'将来構想',label:'共有した図に解釈や訂正を結びつけて、ほかの人が検討を続けられるようにする構想です。',ids:[55,57,58,68,62,64],refs:[52,53,54,55,56,57,58,59,60,61,62]}
];
// Four phrases, four timings. Reading cues never mutate the atlas.
const starts=[0,5000,11000,16000],duration=25000;
let idx=0,view=closeUp.slice(),wideN=-1,phase=-1,choice=null,trail=[],stored=null;
let W=0,H=0,projected=null,req=0,anim=0,presses=new Map(),session=null;
let expanded=false,playing=false,time=0,allowAuto=!reduce.matches&&!location.hash&&!new URLSearchParams(location.search).has('swipe'),frameCue=null;
let started=false,rate=1,clockStart=0,offset=0,blend=null,verse=-1;
const scr=$('scrub'),startButton=$('start'),speedButton=$('speed');
const verses=Array.from(document.querySelectorAll('#slogan>span'));
const viewButtons=Array.from(document.querySelectorAll('[data-view]'));
// Source line index and the start/end of each reading cue, in milliseconds.
const runs=[
 [73,0,1530],[75,0,1530],[76,1530,3970],[77,1530,3970],
 [76,6100,7850],[77,8080,9820],
 [76,11900,14650],[77,11900,14650],
 [77,16150,18200],[76,18500,20100],[77,20500,24250]
];
function stage(){return phase>=0?phaseViews[phase]:wideN>=0?wider[wideN]:scenes[idx]}
function currentTarget(){return phase>=0?phaseViews[phase].camera:wideN>=0?wider[wideN].view:cameraAt(time)}
// Revisit exactly the same fork after looking back at all six points.
function cameraAt(t){
 if(reduce.matches)return (t<5000||t>=11000&&t<16000)?closeUp.slice():still.slice();
 const a=[320,512,22,.399,.805,196],middle=[320,512,20,.36,.79,197];
 if(t<3070)return composeCam(closeUp,a,ease(t/3070),0);
 if(t<5000)return composeCam(a,still,ease((t-3070)/1930),0);
 if(t<11000)return still.slice();
 if(t<12900)return composeCam(still,middle,ease((t-11000)/1900),0);
 if(t<13800)return middle.slice();
 if(t<15800)return composeCam(middle,still,ease((t-13800)/2000),0);
 return still.slice()
}
function hintAt(t){
 if(reduce.matches)return null;
 const cues=[];
 for(const [id,x,y] of runs)if(t>=x&&t<y){
    const f=(t-x)/(y-x);
    cues.push([id,clamp(ease(clamp(f/(t>20490 ? .60 : .85))))])
 }
 return cues.length?cues:null
}
function paint(){
 if(!ctx||!W||!H)return;
 projected=renderModel(ctx,W,H,view,wideN>=0?4+wideN:idx,choice,frameCue,stage())
}
function layout(){
 const box=map.getBoundingClientRect();W=box.width;H=box.height;
 if(!W||!H)return;
 const ratio=Math.min(2.5,window.devicePixelRatio||1,Math.sqrt(4400000/(W*H)));
 const x=Math.round(W*ratio),y=Math.round(H*ratio);
 if(map.width!==x||map.height!==y){map.width=x;map.height=y}
 if(ctx){ctx.setTransform(x/W,0,0,y/H,0,0);paint();map.style.visibility='visible';$('poster').hidden=true}
}
function setText(el,t){if(el.textContent!==t)el.textContent=t}
function stamp(ms){return '0:'+String(Math.floor(ms/1000)).padStart(2,'0')}
function progress(){
 const pos=Math.round(time/50)*50;
 if(+scr.value!==pos)scr.value=String(pos);
 scr.style.setProperty('--fill',(pos/duration*100).toFixed(2)+'%');
 setText($('elapsed'),stamp(time));
 const now=stamp(time)+' / 0:25　'+scenes[idx].name;
 if(scr.getAttribute('aria-valuetext')!==now)scr.setAttribute('aria-valuetext',now);
 const n=wideN<0?idx:3;
 if(n!==verse){
    verse=n;verses.forEach((v,i)=>v.classList.toggle('active',i===n));$('slogan').dataset.verse=String(n)
 }
 if(!choice&&wideN<0&&(idx===1||idx===3)){
   const order=idx===1?[6100,8080,9900]:[16000,18500,20500,24350];
   let spoken=reduce.matches?-1:order.filter(k=>time>=k).length-1;
   wordCues.forEach((v,i)=>v.classList.toggle('speak',i===spoken))
 }
}
function playUI(){
 const end=time>=duration;
 const state=playing?'pause':end?'end':time>0||started?'resume':'play';
 const label={pause:'一時停止',end:'もう一度',resume:'続きから',play:'再生'}[state];
 startButton.dataset.state=state;startButton.querySelector('use').setAttribute('href',playing?'#pause':end?'#reset':'#play');
 setText(startButton.querySelector('span'),label);
 startButton.setAttribute('aria-label','ウォークスルーを'+label+(state==='resume'?'再生':''));
 setText($('gesture'),playing?'図に触れると止まります':expanded?'ドラッグで回転 · ２本指で移動':'上下左右に回す · 点や線を押して読む');
 progress()
}
function otherPoints(item){
 if(item.kind==='l')return lines[item.id].slice(0,2);
 const result=[];
 lines.forEach(([a,b])=>{if(a===item.id)result.push(b);else if(b===item.id)result.push(a)});
 return [...new Set(result)].filter(i=>points[i][1])
}
let wordCues=[];
function explain(){
 const d=stage(),p=$('explanation');
 let html='<p>'+d.description+'</p>';
 if(phase>=0)html='<p><b>'+d.name+'　</b>'+d.label+'</p>';
 else if(wideN<0){
   if(time>=duration)html='<p>今度は、どの点からでも。<br>図の点に触れて、次の点を選べます。</p>';
   else if(idx===0)html='<p>構造をなすのは、概念とその関係。<br>「関係」から二本の線が分かれる。</p>';
   else if(idx===2)html='<p>「連関」を読んでいるあいだも、<br>「階層」へ伸びる線はそこにある。</p>';
   else if(idx===1)html='<p class="phrase">「関係には、<span>階層</span>と<span>連関</span>がある。」</p><p class="intro">口にするとき、どちらかが先になる。</p>';
   else if(idx===3)html='<p class="phrase"><span>連関</span>から、<span>階層</span>へ。再び、<span>連関</span>へ。</p><p class="intro">読む順も、立ち止まる時間も、自分で。</p>'
 }
 p.innerHTML=html;wordCues=Array.from(p.querySelectorAll('.phrase span'))
}
const branchControls=['readHierarchy','readConnection'].map(button=>{
 const id=scenes[3].ids.find(i=>points[i][1]===$(button).textContent);
 if(id===undefined)$(button).hidden=true;
 else $(button).onclick=()=>select({kind:'p',id});
 return [button,id];
});
function info(){
 const d=stage(),wide=wideN>=0;
 $('freeRead').hidden=wide||idx!==3;
 for(const [button,id] of branchControls){
   $(button).setAttribute('aria-pressed',String(choice?.kind==='p'&&choice.id===id));
 }
 steps.forEach((btn,i)=>{if(i===idx)btn.setAttribute('aria-current','step');else btn.removeAttribute('aria-current')});
 $('tour').hidden=wide;$('views').hidden=!wide;
 for(const b of viewButtons)b.setAttribute('aria-pressed',String(+b.dataset.view===wideN));
 $('phases').hidden=wideN!==2;
 $('atlas').setAttribute('aria-pressed',String(wide));
 setText($('atlas').querySelector('span'),wide?'元の視点に戻る':'全景を見る');
 document.querySelectorAll('[data-phase]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.phase===phase)));
 $('selection').hidden=!choice;$('explanation').hidden=!!choice;
 map.setAttribute('aria-label','3DSLの全体構造。'+(phase>=0?d.name+'。'+d.label:d.heading+d.description));
 if(!choice){explain();return}
 const {id,kind}=choice;
 if(kind==='p'){
   const route=lines.filter(l=>l[0]===id||l[1]===id).slice(0,3).map(l=>points[l[0]][1]+' → '+points[l[1]][1]+'（'+l[2]+'）');
   $('picked').textContent=points[id][1];
   $('meaning').textContent=names[id]||route.join(' ／ ')||'この点は、座標の取り方を示す参照点です。'
 }else{
   const [a,b,t,c,dash]=lines[id];$('picked').textContent=points[a][1]+' → '+points[b][1];
   $('meaning').textContent='「'+t+'」　'+(verbs[id]||(dash?'破線は条件によって成り立つ関係です。':'矢印の先へ関係をたどれます。'))
 }
 $('backChoice').hidden=trail.length===0;
 const list=$('neighbors');list.replaceChildren();
 for(const i of otherPoints(choice)){
   const b=document.createElement('button');b.type='button';b.dataset.point=String(i);b.textContent=points[i][1];
   b.setAttribute('aria-label',points[i][1]+'を選択');
   b.addEventListener('click',e=>{select({kind:'p',id:i});if(e.detail===0)$('clear').focus({preventScroll:true})});
   list.appendChild(b)
 }
}
function halt(){
 allowAuto=false;cancelAnimationFrame(req);cancelAnimationFrame(anim);req=anim=0;
 if(playing){playing=false;playUI()}
}
function move(v,ms=780,arc=1){
 cancelAnimationFrame(anim);const a=view.slice(),start=performance.now();
 if(reduce.matches||ms<1){view=v.slice();paint();return}
 function tween(now){
   const f=clamp((now-start)/ms);view=composeCam(a,v,ease(f),arc);
   if(f<1)anim=requestAnimationFrame(tween);else{anim=0;view=v.slice()}
   paint()
 }
 anim=requestAnimationFrame(tween)
}
function select(item,remember=true){
 halt();frameCue=null;
 if(!item)trail=[];
 else if(remember&&choice&&(item.kind!==choice.kind||item.id!==choice.id)){trail.push({...choice});if(trail.length>96)trail.shift()}
 choice=item?{kind:item.kind,id:item.id}:null;
 info();progress();paint()
}
function seek(t){
 halt();time=clamp(t,0,duration);idx=chapterAt(time);choice=null;trail=[];started=true;
 view=cameraAt(time);frameCue=hintAt(time);info();playUI();paint()
}
function chapterAt(t){return starts.reduce((n,limit,i)=>t>=limit?i:n,0)}
function toStep(i){
 const moments=[0,6700,13100,17000];
 seek(moments[i])
}
function toPhase(n){
 halt();phase=n;choice=null;trail=[];frameCue=null;wideN=2;info();playUI();move(phaseViews[n].camera,950)
}
function toView(n){
 halt();phase=-1;wideN=n;trail=[];choice=null;frameCue=null;
 info();playUI();move(wider[n].view,1070)
}
function showAtlas(){
 halt();
 if(wideN<0){
    stored={view:view.slice(),choice,trail,frameCue,idx,time};
    toView(2)
 }else{
    wideN=phase=-1;
    const sv=stored;choice=sv.choice;trail=sv.trail;frameCue=sv.frameCue;idx=sv.idx;time=sv.time;stored=null;
    info();playUI();move(sv.view,970)
 }
}
function tick(now){
 if(!playing)return;
 time=Math.min(duration,offset+Math.max(0,now-clockStart)*rate);
 const next=chapterAt(time);
 if(next!==idx||time>=duration){idx=next;info()}
 const v=cameraAt(time);
 if(blend&&now<blend.until)view=composeCam(blend.from,v,ease(clamp(1-(blend.until-now)/blend.ms)));
 else{view=v;blend=null}
 frameCue=hintAt(time);
 if(time===duration){playing=false;req=0;playUI()}else{progress();req=requestAnimationFrame(tick)}
 paint()
}
function run(){
 if(playing){halt();return}
 if(wideN>=0)return;
 halt();
 if(time>=duration){time=0;idx=0;view=cameraAt(0)}
 choice=null;trail=[];started=playing=true;
 clockStart=performance.now();offset=time;
 const delta=sub(view,cameraAt(time));
 const ms=reduce.matches?0:Math.min(770,Math.hypot(delta[0],delta[1],delta[2],delta[3]*58,delta[4]*58,delta[5])*24);
 blend=ms>.5?{from:view.slice(),ms,until:clockStart+ms}:null;
 frameCue=hintAt(time);info();playUI();paint();req=requestAnimationFrame(tick)
}
function changeRate(){
 const speeds=[1,1.5,2,.5];rate=speeds[(speeds.indexOf(rate)+1)%speeds.length];
 speedButton.textContent=rate+'×';speedButton.setAttribute('aria-label','再生速度 '+rate+'倍。押して変更');
 if(playing){clockStart=performance.now();offset=time}
}
function autoStart(){
 if(!allowAuto||playing||document.hidden||reduce.matches||!ctx||W<1||H<1)return;
 const r=map.getBoundingClientRect();if(r.bottom<=0||r.top>=window.innerHeight)return;
 allowAuto=false;run()
}
function focusPick(){
 if(!choice)return;
 halt();
 const ids=choice.kind==='p'?[choice.id]:lines[choice.id].slice(0,2);
 const [a,b]=[origins[ids[0]],origins[ids[1]??ids[0]]],length=Math.hypot(...sub(b,a));
 const center=mul(add(a,b),.5);
 const span=Math.max(choice.kind==='p'?157:125,length*1.9);
 const elevation=choice.kind==='p'?.65:.71;
 move([...center,.60,elevation,span],620,.36)
}
function reset(){halt();move(currentTarget(),530,.4)}
function zoom(f){
 halt();view=toneView([...view.slice(0,5),view[5]*f]);paint()
}
function rotate(dx,dy){
 view=toneView([...view.slice(0,3),view[3]+dx,view[4]+dy,view[5]]);
 view[3]=clamp(view[3],.012,1.55);view[4]=clamp(view[4],.025,1.36);paint()
}
function pan(dx,dy){
 const offset=projected.cam.shift(dx,dy);
 view=[...sub(view.slice(0,3),offset),...view.slice(3)];paint()
}
function grow(){
 halt();expanded=!expanded;document.body.classList.toggle('enlarged',expanded);
 const b=$('expandView'),title=expanded?'元の大きさに戻す':'図を広げる';
 b.setAttribute('aria-label',title);b.setAttribute('title',title);b.setAttribute('aria-pressed',String(expanded));
 playUI();
 $('menuPanel').open=false;
 for(const e of document.querySelectorAll('header,.copy,.band,.resources,.source-view,footer,.ui-skip-link'))e.inert=expanded;
 layout();requestAnimationFrame(layout);b.focus({preventScroll:true})
}
function hit(x,y){
 if(!projected)return null;
 const p=[x,y];
 let label=projected.hits.find(h=>h.bounds&&x>=h.bounds[0]-2&&x<=h.bounds[2]+2&&y>=h.bounds[1]-3&&y<=h.bounds[3]+3);
 if(label)return label;
 let best=null,dist=1e6;
 for(const h of projected.hits){
    const d=Math.hypot(...sub(h.at,p));
    const lim=h.priority?15:8;
    if(d<lim&&d<dist){best=h;dist=d}
 }
 if(best)return best;
 for(const l of projected.rendered){
    const a=l.a,b=l.b,v=sub(b,a),d=dot(v,v);
    if(d<.1)continue;
    const base=add(a,mul(v,clamp(dot(sub(p,a),v)/d)));
    const r=Math.hypot(...sub(p,base));
    if(r<(l.important?12:7)&&r<dist){best=l;dist=r}
 }
 return best
}
$('readTime').onclick=()=>halt();
function readAt(p){const h=hit(p[0],p[1]);if(!h&&!choice)return;select(h&&choice&&h.kind===choice.kind&&h.id===choice.id?null:h)}
function point(e){let r=map.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
// The canvas owns both axes. Outside it, the document keeps native scrolling.
function begin(e){
 if(e.button!==0&&e.button!==2)return;
 halt();let p=point(e);presses.set(e.pointerId,p);
 try{map.setPointerCapture(e.pointerId)}catch{}
 if(presses.size===1)session={p0:p,last:p,swiped:false,pan:e.button===2||e.shiftKey};
 else if(presses.size===2){const [a,b]=[...presses.values()];session={last:mul(add(a,b),.5),size:Math.hypot(...sub(a,b)),swiped:true,multi:true}}
}
function drag(e){
 const p=point(e);
 if(!session||!presses.has(e.pointerId)){if(e.pointerType==='mouse')map.style.cursor=hit(...p)?'pointer':'grab';return}
 presses.set(e.pointerId,p);
 if(presses.size>=2){
   const [a,b]=[...presses.values()],mid=mul(add(a,b),.5),size=Math.hypot(...sub(a,b));
   if(size<5||!session.size)return;
   let v0=projected.cam.shift(session.last[0]-W/2,session.last[1]-H/2),s0=view[5];
   const s=clamp(s0*session.size/size,85,4000);
   const v1=mul(projected.cam.shift(mid[0]-W/2,mid[1]-H/2),s/s0);
   view=[...add(view.slice(0,3),sub(v0,v1)),view[3],view[4],s];paint();
   session.last=mid;session.size=size;session.swiped=true;return
 }
 if(session.multi)return;
 if(Math.hypot(...sub(p,session.p0))<5&&!session.swiped)return;
 session.swiped=true;const [dx,dy]=sub(p,session.last);
 if(session.pan)pan(dx,dy);else rotate(dx/W*2.05,-dy/H*1.46);
 session.last=p
}
function end(e){
 if(!presses.has(e.pointerId))return;
 presses.delete(e.pointerId);
 if(presses.size===1&&session?.multi){
   const [last]=presses.values();
   session={last,p0:last,swiped:true,pan:false};
 }
 if(!presses.size){
     if(session&&!session.swiped&&e.type==='pointerup'&&!session.pan)readAt(point(e));session=null
 }
}
map.addEventListener('pointerdown',begin);map.addEventListener('pointermove',drag);
for(const type of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(type,end);
map.addEventListener('contextmenu',e=>e.preventDefault());
map.addEventListener('wheel',e=>{if(e.deltaY===0||e.ctrlKey)return;e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.0015,-.38,.38)))},{passive:false});
map.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','0','+','=','-'].includes(e.key))return;
 e.preventDefault();halt();
 if(e.key==='0'){reset();return}
 if(['+','=','-'].includes(e.key)){zoom(e.key==='-'?1.22:1/1.22);return}
 let x=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),y=(e.key==='ArrowDown')-(e.key==='ArrowUp');
 if(e.shiftKey)pan(24*x,24*y);else rotate(.12*x,-.12*y)
});
steps.forEach((b,n)=>b.addEventListener('click',()=>toStep(n)));
$('pickFocus').addEventListener('click',focusPick);
startButton.addEventListener('click',run);
speedButton.addEventListener('click',changeRate);
scr.addEventListener('pointerdown',halt);
scr.addEventListener('input',()=>seek(Number(scr.value)));
scr.addEventListener('keydown',e=>{
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();seek(time+(e.key==='ArrowRight'?1000:-1000))
 }
});
$('atlas').addEventListener('click',showAtlas);
$('backChoice').addEventListener('click',()=>{if(trail.length)select(trail.pop(),false)});
viewButtons.forEach(b=>b.addEventListener('click',()=>toView(+b.dataset.view)));
for(const b of document.querySelectorAll('[data-phase]'))b.addEventListener('click',()=>toPhase(+b.dataset.phase));
$('zoomIn').addEventListener('click',()=>zoom(.8));$('zoomOut').addEventListener('click',()=>zoom(1.25));
$('restore').addEventListener('click',reset);$('expandView').addEventListener('click',grow);
$('clear').addEventListener('click',()=>select(null));
const help=$('help');
function closeHelp(){if(help.close)help.close();else help.open=false;$('openHelp').focus({preventScroll:true})}
$('openHelp').addEventListener('click',()=>{
 halt();
 let d=stage();
 const list=$('accessibleList');
 const title=document.createElement('h3');
 title.textContent='この場面の点と線';
 list.replaceChildren(title);
 function label(id,text){
   const button=document.createElement('button');
   button.type='button';button.dataset.read=id;button.textContent=text;
   list.append(button)
 }
 for(const i of d.ids)label('p'+i,points[i][1]);
 for(const i of d.refs){
   const [from,to,text]=lines[i];
   label('l'+i,points[from][1]+' → '+points[to][1]+'　'+text)
 }
 if(help.showModal)help.showModal();else help.open=true;
 help.scrollTop=0
});
$('closeHelp').addEventListener('click',closeHelp);
$('accessibleList').addEventListener('click',e=>{
 const el=e.target.closest('[data-read]');if(!el)return;
 const text=el.dataset.read;closeHelp();select({kind:text[0],id:Number(text.slice(1))})
});
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 if(help.open){e.preventDefault();closeHelp()}else if($('menuPanel').open)$('menuPanel').open=false;
 else if(choice)select(null);else if(expanded)grow();else if(wideN>=0)showAtlas();else if(playing)halt()
});
document.addEventListener('click',e=>{if(!e.target.closest('#menuPanel')||e.target.closest('a'))$('menuPanel').open=false});
const examples = [...document.querySelectorAll('.example')];
function showExample(btn, open) {
  $(btn.getAttribute('aria-controls')).hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.querySelector('span').textContent = open ? '具体例を閉じる' : '具体例を見る';
}
for (const btn of examples) {
  btn.addEventListener('click', () => showExample(btn, btn.getAttribute('aria-expanded') !== 'true'));
}
const more = $('more');
const extra = [...document.querySelectorAll('.additional')];
const moreLabel = more?.querySelector('span').textContent;
function showMore(open) {
  if (!more) return;
  extra.forEach(card => card.hidden = !open);
  more.setAttribute('aria-expanded', String(open));
  more.querySelector('span').textContent = open ? '最初の3作品に戻す' : moreLabel;
}
more?.addEventListener('click', () => {
  const open = more.getAttribute('aria-expanded') !== 'true';
  showMore(open);
  if (open) {
    extra[0].querySelector('a').focus({preventScroll:true});
    extra[0].scrollIntoView({block:'nearest'});
  } else $('works').scrollIntoView({block:'start'});
});
// Restore this history entry only. Bookmarks and fresh visits start with the tour.
$('works').addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const works = {
    expanded: more?.getAttribute('aria-expanded') === 'true',
    examples: examples.filter(btn => btn.getAttribute('aria-expanded') === 'true').map(btn => btn.getAttribute('aria-controls')),
    scroll: scrollY
  };
  history.replaceState({...history.state, works}, '');
});
window.addEventListener('pageshow', event => {
  const previous = history.state?.works;
  if (!previous || (!event.persisted && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward')) return;
  showMore(previous.expanded);
  for (const btn of examples) showExample(btn, previous.examples.includes(btn.getAttribute('aria-controls')));
  window.scrollTo({top: previous.scroll, behavior: 'instant'});
});
window.addEventListener('resize',layout);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(playing||anim)halt()}else if(allowAuto)autoStart()});
window.addEventListener('pagehide',halt);
if(reduce.addEventListener)reduce.addEventListener('change',()=>{if(reduce.matches){halt();frameCue=null;progress();paint()}});
$('menuPanel').addEventListener('toggle',()=>{if($('menuPanel').open)halt()});
if('ResizeObserver' in window)new ResizeObserver(layout).observe($('viewport'));
if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{
 if(!e.isIntersecting&&playing)halt();
 else if(e.isIntersecting&&allowAuto)autoStart()
}).observe(map);
if(document.fonts)document.fonts.ready.then(layout);
$('original-atlas').addEventListener('toggle',()=>{if($('original-atlas').open)halt()});
if(ctx)$('main').classList.add('ready');
info();playUI();layout();autoStart();
