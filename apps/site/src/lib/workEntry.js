// Orthographic projection. A label's right/down vectors are fixed to its 3D plane.
const plus = ([x,y],[a,b])=>[x+a,y+b];
const minus = ([x,y],[a,b])=>[x-a,y-b];
const scale = ([x,y],s)=>[x*s,y*s];
const length = v=>Math.hypot(...v);
const normal = v=>scale(v,1/(length(v)||1));
const dot = ([x,y],[a,b])=>x*a+y*b;
const perp = ([x,y])=>[-y,x];
const cross = ([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const mix = (a,b,t)=>plus(scale(a,1-t),scale(b,t));
const clamp = (v,lo,hi)=>Math.max(lo,Math.min(v,hi));
function svg(tag,attrs,parent) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  parent.append(el);
  return el;
}
function projection(yaw,pitch) {
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
  const c=Math.cos(a),s=Math.sin(a),t=Math.sin(b),u=Math.cos(b);
  return ([x,y,z])=>[-c*x+s*y,t*(s*x+c*y)-u*z];
}
function labelShape(project,pose,text,size,at,vertical=false) {
  const ex = project(cross(pose.up,pose.front)), ey = scale(project(pose.up),-1);
  const rows = vertical ? Array.from(text) : text.split('\n');
  const units = rows.map(row=>Array.from(row).reduce((n,x)=>n+(/[!-~]/.test(x)?.59:1),0));
  const ax = scale(ex,(Math.max(...units)+.12)*size/2), ay = scale(ey,rows.length*size*.55);
  const pad = [0,1].map(k=>Math.abs(ax[k])+Math.abs(ay[k]));
  return {ex,ey,rows,ax,ay,at,pad,size};
}
// Test in each plane's basis, not only in an axis-aligned screen rectangle.
function overlaps(p,q,gap=5) {
  const d=minus(p.at,q.at);
  const radius=(u,a)=>Math.abs(dot(u.ax,a))+Math.abs(dot(u.ay,a));
  return [p.ax,p.ay,q.ax,q.ay].every(side=>{
    const a=normal(perp(side));
    return Math.abs(dot(d,a))<radius(p,a)+radius(q,a)+gap;
  });
}
function clearance(box,dir) {
  if(!box)return 3;
  const {ax,ay}=box;
  const cross2=(a,b)=>dot(perp(a),b);
  return Math.abs(cross2(ax,ay))/Math.max(.0001,Math.abs(cross2(dir,ay)),Math.abs(cross2(dir,ax)))+4;
}
function drawWord(el,box,color,weight,stroke,selected=false) {
  const {ex,ey,rows,size,at}=box;
  const g=svg('g',{transform:'matrix('+[...ex,...ey,...at].join(' ')+')'},el);
  if(selected) {
    const w=length(box.ax)*2/length(ex)+9,h=length(box.ay)*2/length(ey)+7;
    svg('rect',{x:-w/2,y:-h/2,width:w,height:h,fill:color,'fill-opacity':.16,rx:2},g);
    svg('path',{d:'M'+[-w/2,h/2]+'h'+w,stroke:color,'stroke-width':1.6},g);
  }
  for(const [i,row] of rows.entries()) {
    const y=(i-(rows.length-1)/2)*size*1.1+size*.36;
    svg('text',{x:0,y,'text-anchor':'middle','font-size':size,'font-weight':weight,
      fill:color,stroke:'#000','stroke-linejoin':'round','paint-order':'stroke','stroke-width':stroke},g).textContent=row;
  }
}
function fit(items,shapes,w,h,pad) {
  // Largest uniform scale that keeps every projected corner inside the same viewport.
  const bounds = zoom => [0,1].map(k=>{
    let low=Infinity,high=-Infinity;
    for(const p of items) {
      const d=shapes.get(p.id)?.pad[k]||0,x=p.at[k]*zoom;
      low=Math.min(low,x-d);high=Math.max(high,x+d);
    }
    return {center:(low+high)/2,span:high-low};
  });
  const span=[0,1].map(k=>Math.max(...items.map(p=>p.at[k]))-Math.min(...items.map(p=>p.at[k])));
  let lo=0,hi=Math.max(w,h)/Math.max(.001,...span);
  for(let step=0;step<16;step++){
    const mid=(lo+hi)/2,[x,y]=bounds(mid);
    if(x.span>w-pad*2||y.span>h-pad*2)hi=mid;else lo=mid;
  }
  const center=bounds(lo).map(v=>v.center);
  return {zoom:lo,center};
}
export function layout(doc,w,h,angle,whole) {
  const unit=projection(angle,doc.view[1]);
  const all=doc.nodes.map(n=>({...n,at:unit(n.pos)}));
  const byId=new Map(all.map(n=>[n.id,n]));
  const core=doc.terms.map(t=>byId.get(t.id));
  const maxSize=Math.max(...core.map(n=>n.size));
  const size0=clamp(Math.min(w*.094,h*.112),22,49);
  const screen=[w/2,h/2];
  let near,boxes;
  const put=(p,f)=>plus(screen,minus(scale(p,f.zoom),f.center));
  for(let size=size0;size>=10;size-=.75) {
    boxes=new Map(core.map(p=>[p.id,labelShape(unit,p,p.text,size*(.76+.24*Math.sqrt(p.size/maxSize)),p.at)]));
    near=fit(core,boxes,w,h,Math.max(12,w*.046));
    const placed=[...boxes.values()];
    for(const b of placed)b.at=put(b.at,near);
    if(!placed.some((b,i)=>placed.slice(i+1).some(t=>overlaps(b,t,14))))break;
  }
  const far=fit(all,new Map(),w,h,Math.max(28,w*.085));
  const project=p=>put(unit(p),whole?far:near);
  for(const p of all)p.xy=project(p.pos);
  if(whole)boxes.clear();
  const visible = box=>box.at.every((x,k)=>x>box.pad[k]+4 && x<[w,h][k]-box.pad[k]-4);
  const clear = b=>visible(b)&&![...boxes.values()].some(q=>overlaps(q,b,4));
  // Prefer an unbroken foreground. Captions which do not fit remain in the legend.
  const captions=new Map(),used=[];
  const links=new Map(doc.links.map(l=>[l.id,l]));
  for (const id of doc.lines) {
    if(whole)break;
    const link=links.get(id);
    if(!link.caption||!link.pose)continue;
    const a=byId.get(link.from).xy,b=byId.get(link.to).xy,dir=normal(minus(b,a));
    const start=plus(a,scale(dir,clearance(boxes.get(link.from),dir)));
    const end=minus(b,scale(dir,clearance(boxes.get(link.to),dir)+7));
    const middle=mix(start,end,.5);
    const vertical=link.writing ? link.writing==='vertical-rl' :
      Math.abs(dot(dir,normal(unit(link.pose.up))))>.85;
    const side=normal(perp(dir));
    for(let size=Math.min(19,w*.041);size>=12;size-=1) {
      const box=labelShape(unit,link.pose,link.caption,size,middle,vertical);
      const sideSize=Math.abs(dot(box.ax,side))+Math.abs(dot(box.ay,side));
      if(Math.abs(dot(perp(box.ex),box.ey))<.28 || sideSize>size*1.65)continue;
      for(const sign of [1,-1]) {
        box.at=plus(middle,scale(side,sign*(sideSize+4)));
        if(clear(box)&&!used.some(q=>overlaps(q,box))) {
          captions.set(id,box);used.push(box);break;
        }
      }
      if(captions.has(id))break;
    }
  }
  const priority=new Set(doc.terms.map(t=>t.id));
  const rest=all.filter(p=>!priority.has(p.id)).sort((p,q)=>q.size-p.size);
  for(const p of whole?[...core,...rest]:rest) {
    if(whole&&boxes.size>=Math.max(10,Math.floor(w*h/8500)))break;
    if(!p.text||!p.up||!p.front||p.text.length>18||p.xy[0]<0||p.xy[1]<0||p.xy[0]>w||p.xy[1]>h)continue;
    const size=whole ? clamp(w*.044,14,20) : clamp(near.zoom*p.size*.85,12,Math.min(21,size0*.61));
    const box=labelShape(unit,p,p.text,size,p.xy);
    if(clear(box)&&!used.some(q=>overlaps(q,box,8))&&Math.abs(dot(box.ex,perp(box.ey)))>.23)boxes.set(p.id,box);
  }
  return {all,byId,core,rest,links,project,boxes,captions};
}

export function paint(scene,doc,view,whole,choice) {
  const {byId,links,core,rest,boxes,captions,project}=view;
  const layer=document.createDocumentFragment();
  const route=new Map();
  const onLine=id=>!choice||choice.lines.includes(id);
  const onNode=id=>!choice||choice.points.includes(id);
  function edge(l,focus) {
    const active=focus&&onLine(l.id);
    let a=byId.get(l.from).xy,b=byId.get(l.to).xy;
    const mid=l.via.map(project);
    const path=[a,...mid,b].filter((p,i,arr)=>!i||length(minus(p,arr[i-1]))>.01);
    if(path.length<2)return;
    const dir=normal(minus(path[1],a)),last=normal(minus(b,path.at(-2)));
    const max=mid.length?0: .44*length(minus(a,b));
    if(!mid.length) {
      const paired=focus&&doc.lines.some(id=>links.get(id).from===l.to&&links.get(id).to===l.from);
      const offset=scale(perp(dir),paired?(whole?1.5:3.2):0);
      a=plus(plus(a,offset),scale(dir,Math.min(max,clearance(boxes.get(l.from),dir))));
      b=plus(minus(b,scale(dir,Math.min(max,clearance(boxes.get(l.to),dir)))),offset);
      path[0]=a;path[1]=b;
    }
    const arrow=l.sense!=='neutral',weight=focus?(whole?1.85:2.1):whole?1.04:1.12;
    const size=Math.min(length(minus(b,path.at(-2)))*.33,focus?(whole?5:10):whole?3.5:6);
    const line=svg('g',{opacity:active?1:focus?.29:whole?.31:.15,'pointer-events':'none'},layer);
    function tip(point,d) {
      const back=minus(point,scale(d,size)),wing=scale(perp(d),size*.43);
      svg('polygon',{points:[point,plus(back,wing),minus(back,wing)].join(' '),fill:l.color},line);
      return back;
    }
    if(arrow)path[path.length-1]=tip(b,last);
    if(l.sense==='bidirectional')path[0]=tip(a,scale(dir,-1));
    svg('polyline',{points:path.join(' '),stroke:l.color,'stroke-width':weight,fill:'none',
      'stroke-dasharray':l.style==='dashed'?(whole?'5 3':'8 5'):l.style==='dotted'?'2 4':'none'},line);
    if(focus) {
      line.dataset.link=l.id;
      if(arrow&&active)route.set(l.id,{a,b,color:l.color});
    }
  }
  for(const l of doc.links)if(!doc.lines.includes(l.id))edge(l,false);
  const drawNode=(n,focus)=>{
    const active=focus&&onNode(n.id), box=boxes.get(n.id);
    const selected=choice?.id===n.id;
    const alpha=active?1:focus?.47:whole?(box?.75:.38):.225;
    const group=svg('g',{opacity:alpha},layer);
    if(focus)group.style.filter='brightness(1.15)';
    if(focus) {
      group.dataset.pick=n.id;
      if(box)svg('rect',{x:n.xy[0]-Math.max(21,box.pad[0]),y:n.xy[1]-Math.max(21,box.pad[1]),
        width:Math.max(42,box.pad[0]*2),height:Math.max(42,box.pad[1]*2),fill:'transparent'},group);
      if(whole)svg('circle',{cx:n.xy[0],cy:n.xy[1],r:6,fill:n.color,'fill-opacity':.23},group);
    }
    if(box)drawWord(group,box,n.color,focus?700:500,focus?3.4:2,selected);
    else svg('circle',{cx:n.xy[0],cy:n.xy[1],r:focus?3.6:1.5,fill:n.color},group);
  };
  for(const n of rest)drawNode(n,false);
  for(const id of doc.lines)edge(links.get(id),true);
  for(const [id,box] of captions)drawWord(svg('g',{opacity:onLine(id)?1:.32},layer),box,links.get(id).ink,500,3);
  for(const n of core)drawNode(n,true);
  const beam=svg('g',{visibility:'hidden','pointer-events':'none'},layer);
  for(const [r,opacity] of [[14,.10],[9,.21],[5,.55],[2.6,1]])
    svg('circle',{r,opacity,fill:r<3?'white':'currentColor'},beam);
  scene.replaceChildren(layer);
  return {beam,route:[...route.values()]};
}

export function mountWorkEntry(root) {
  const $=q=>root.querySelector(q);
  const doc=JSON.parse($('[data-projection]').textContent);
  const scene=$('.we-drawing'), holder=$('.we-scene'), play=$('[data-play]'),zoom=$('[data-whole]');
  const modal=$('dialog'), answer=$('[data-answer]'), controls=[...root.querySelectorAll('[data-case],[data-node]')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let view,animation=0,angle=doc.view[0],whole=false,choice=null,w,h,draw,drag,autoplay=true,visible=false,raf=0;
  function render(){
    if(!w||!h)return;
    view=layout(doc,w,h,angle,whole);
    update();
  }
  function update(){
    draw=paint(scene,doc,view,whole,choice);
    play.disabled=!draw.route.length;
    if(!animation) {
      play.querySelector('span').textContent=play.disabled?'向きなし':'線をたどる';
      play.querySelector('svg').toggleAttribute('hidden',play.disabled);
    }
    zoom.setAttribute('aria-pressed',whole);
    zoom.querySelector('span').textContent=whole?'元の範囲へ':'全景';
  }
  function stop() {
    autoplay=false;
    cancelAnimationFrame(animation);animation=0;
    draw?.beam.setAttribute('visibility','hidden');
    play.querySelector('span').textContent=play.disabled?'向きなし':'線をたどる';
    play.querySelector('path').setAttribute('d','m7 4 12 8-12 8z');
  }
  function trace(){
    if(animation){stop();return}
    if(!draw?.route.length||document.hidden)return;
    autoplay=false;
    play.querySelector('span').textContent='光を止める';
    play.querySelector('path').setAttribute('d','M9 5v14m6-14v14');
    const start=performance.now();
    function tick(now){
      const t=Math.max(0,(now-start)/1040),i=Math.floor(t);
      const link=draw.route[i];
      if(!link||document.hidden||!visible){stop();return}
      const u=Math.min(1,(t-i)*1.12);
      draw.beam.setAttribute('visibility','visible');
      draw.beam.setAttribute('transform','translate('+mix(link.a,link.b,u).join(' ')+')');
      draw.beam.setAttribute('color',link.color);
      draw.beam.setAttribute('opacity',clamp(Math.min(u,1-u)*10,0,1));
      animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
  }
  function select(key) {
    stop();
    const term=doc.terms.find(t=>t.id===key);
    choice=choice?.key===key?null:term?{
      id:key,key,points:[key],text:term.note,
      lines:doc.lines.filter(id=>[view.links.get(id).from,view.links.get(id).to].includes(key))
    }:doc.cases.find(c=>c.label===key);
    if(choice){
      choice={...choice,key};
      if(term)choice.points=[...new Set([key,...choice.lines.flatMap(id=>{
        const l=view.links.get(id);return [l.from,l.to];
      })])];
    }
    for(const b of controls)b.setAttribute('aria-pressed',String((b.dataset.case||b.dataset.node)===choice?.key));
    $('[data-question]').textContent=choice?.id?controls.find(b=>b.dataset.node===key).textContent:doc.question;
    answer.textContent=choice?.text||doc.lead;
    $('.we-prompt').toggleAttribute('data-response',!!choice);
    // Keep the projection mounted while the optional example is read.
    for(const el of root.querySelectorAll('[data-example-case]'))
      el.hidden=!!choice && el.dataset.exampleCase!==choice.key;
    for(const el of root.querySelectorAll('[data-example-term]'))
      el.hidden=el.dataset.exampleTerm!==choice?.id;
    $('.we-result').hidden=!choice;
    for(const li of root.querySelectorAll('[data-relation]'))li.hidden=!choice?.lines.includes(li.dataset.relation);
    update();
  }
  const resize=()=>{
    const r=holder.getBoundingClientRect();
    if(!r.width||!r.height||w===r.width&&h===r.height)return;
    if(animation)stop();
    w=r.width;h=r.height;
    scene.setAttribute('viewBox',[0,0,w,h].join(' '));
    render();
  };
  resize();
  if(!view)return;
  root.classList.add('we-ready');
  select(null);autoplay=true;
  const listener=new AbortController();
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:listener.signal});
  for(const b of controls)listen(b,'click',()=>select(b.dataset.node||b.dataset.case));
  listen($('[data-clear]'),'click',()=>{const current=controls.find(b=>b.getAttribute('aria-pressed')==='true');select(null);current?.focus({preventScroll:true})});
  listen(play,'click',trace);
  listen(zoom,'click',()=>{stop();whole=!whole;render()});
  listen($('[data-key]'),'click',()=>{stop();modal.showModal()});
  listen($('[data-close]'),'click',()=>modal.close());
  listen($('[data-reset]'),'click',()=>{
    modal.close();angle=doc.view[0];whole=false;select(null);render();
  });
  listen(scene,'keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
    e.preventDefault();stop();
    angle=e.key==='Home'?doc.view[0]:clamp(angle+(e.key==='ArrowLeft'?-5:5),8,79);
    render();
  });
  listen(scene,'pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    stop();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,moved:false};
    scene.setPointerCapture(e.pointerId);
  });
  listen(scene,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x;
    if(!drag.moved&&Math.abs(dx)<6)return;
    drag.moved=true;
    angle=clamp(drag.angle+dx*80/w,8,79);
    if(!raf)raf=requestAnimationFrame(()=>{raf=0;render()});
  });
  listen(scene,'pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9) {
      const r=scene.getBoundingClientRect(),xy=[e.clientX-r.left,e.clientY-r.top];
      const target=view.core.map(n=>{
        const pad=view.boxes.get(n.id)?.pad||[0,0],d=minus(xy,n.xy);
        return {id:n.id,distance:Math.hypot(...d.map((x,k)=>x/Math.max(22,pad[k]+4)))};
      }).sort((a,b)=>a.distance-b.distance)[0];
      if(target.distance<=1.12)select(target.id);
    }
    drag=null;
  });
  listen(scene,'lostpointercapture',()=>{drag=null});
  listen(document,'visibilitychange',()=>{if(document.hidden)stop()});
  listen(reduced,'change',stop);
  const observer=new IntersectionObserver(([e])=>{
    visible=e.intersectionRatio>=.32;
    if(!visible&&animation)stop();
    if(visible&&autoplay&&!reduced.matches)trace();
  },{threshold:[0,.32]});
  observer.observe(holder);
  const sizing=new ResizeObserver(resize);
  sizing.observe(holder);
  return ()=>{root.classList.remove("we-ready");stop();cancelAnimationFrame(raf);observer.disconnect();sizing.disconnect();listener.abort()};
}
