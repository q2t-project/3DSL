// Read the published model only on demand. The guide keeps its own camera and history.
import {layout, paint} from './workEntry.js';

export function connectOriginal(root) {
  const entry=document.querySelector('[data-work-entry],[data-information-entry],.direct-entry');
  const stage=document.getElementById('reading-diagram');
  if(!entry||!stage)return;
  const link=entry.querySelector('[data-entry-reader]');
  const spec=JSON.parse(entry.querySelector('[data-projection]')?.textContent||'{}');
  const scene=root.querySelector('svg'), status=root.querySelector('[role=status]');
  const control=root.querySelector('[data-scale]'), list=root.querySelector('ul');
  const angle=root.querySelector('input');
  stage.before(root);
  let model,projection,choice,source,whole=false,epoch=0;
  const draw=()=>{
    if(!projection||root.hidden||!scene.clientWidth)return;
    const w=scene.clientWidth,h=scene.clientHeight;
    scene.setAttribute('viewBox',[0,0,w,h].join(' '));
    paint(scene,projection,layout(projection,w,h,Number(angle.value),whole),whole,choice);
    control.textContent=whole?'選択に寄る':'全景を見る';
  };
  new ResizeObserver(draw).observe(scene);
  angle.oninput=draw;
  control.onclick=()=>{whole=!whole;draw()};
  root.querySelector('[data-continue]').onclick=()=>{stage.scrollIntoView();stage.querySelector('iframe')?.focus({preventScroll:true})};
  root.querySelector('[data-back]').onclick=()=>{
    epoch++;
    root.hidden=true;
    history.replaceState(history.state,'',location.pathname+location.search);
    entry.scrollIntoView({block:'start'});
    source.focus({preventScroll:true});
  };
  for(const button of entry.querySelectorAll('[data-original-id]:not([data-term])')){
    button.hidden=false;
    button.onclick=()=>{
      const turnOn=button.getAttribute('aria-pressed')!=='true';
      for(const other of entry.querySelectorAll('[data-original-id]:not([data-term])'))other.setAttribute('aria-pressed',String(turnOn&&button===other));
    };
  }
  function show(raw,ids,lineIds,label){
    const frame=spec.frame??raw.points.find(p=>p.meta.uuid===ids[0])?.appearance.frames?.[0];
    const visible=a=>a.visible!==false&&(frame==null||!a.frames?.length||a.frames.includes(frame));
    const nodes=new Map();
    for(const {meta,appearance:a} of raw.points){
      if(!visible(a)&&!ids.includes(meta.uuid))continue;
      const t=a.marker?.text;
      nodes.set(meta.uuid,{id:meta.uuid,pos:a.position,text:t?.content||'',size:t?.size||1,
        front:t?.pose?.front,up:t?.pose?.up,color:t?.color||a.marker?.common?.color||'#ccdce5'});
    }
    const links=[],selected=[];
    for(const {meta,appearance:a,signification:s={}} of raw.lines){
      let from=a.end_a.ref,to=a.end_b.ref;
      if(!visible(a)||!nodes.has(from)||!nodes.has(to))continue;
      const via=[...(a.geometry?.polyline_points||[])];
      if(s.sense==='b_to_a'){[from,to]=[to,from];via.reverse()}
      const edge={id:meta.uuid,from,to,via,sense:s.sense,style:a.line_style,color:a.color||'#b9d6df',caption:s.caption||''};
      links.push(edge);
      if(lineIds?lineIds.includes(edge.id):ids.includes(from)||ids.includes(to))selected.push(edge);
    }
    const focus=[...new Set([...ids,...selected.flatMap(e=>[e.from,e.to])])];
    const terms=focus.map(id=>nodes.get(id)).filter(n=>n?.text&&n.front&&n.up);
    if(!ids.every(id=>terms.some(n=>n.id===id))||lineIds?.some(id=>!selected.some(e=>e.id===id)))throw Error('Unresolved original selection');
    projection={nodes:[...nodes.values()],links,terms,lines:selected.map(e=>e.id),view:spec.view||[38,24]};
    choice={id:ids.length===1?ids[0]:null,points:focus,lines:projection.lines};
    status.textContent='原図 ｜ '+label;
    scene.setAttribute('aria-label',status.textContent);
    list.replaceChildren();
    for(const e of selected){
      const li=document.createElement('li');
      const arrow=e.sense==='neutral'?' — ':e.sense==='bidirectional'?' ↔ ':' → ';
      li.textContent=[nodes.get(e.from).text,arrow,nodes.get(e.to).text,'　',e.caption].join('');
      list.append(li);
    }
    root.querySelector('details').hidden=!selected.length;
    angle.value=String(projection.view[0]);
    whole=false;
    root.querySelector('[data-plot]').hidden=false;
    draw();
  }
  link.addEventListener('click',async()=>{
    const current=++epoch;
    source=entry.querySelector('button[aria-pressed="true"]:is([data-node],[data-case],[data-term],[data-original-id])')||link;
    projection=null;
    root.hidden=false;
    root.querySelector('details').open=false;
    root.querySelector('[data-plot]').hidden=true;
    status.textContent='';
    if(source===link)return;
    requestAnimationFrame(()=>{if(current===epoch)root.scrollIntoView({block:'start'})});
    const group=spec.cases?.find(c=>c.label===source.dataset.case);
    const ids=group?.points||[source.dataset.node||source.dataset.originalId];
    const label=source.textContent.trim();
    status.textContent='原図を読み込み中…';
    try{
      model??=entry.querySelector('#entry-source')?JSON.parse(entry.querySelector('#entry-source').textContent):
        await fetch(root.dataset.original).then(r=>{if(!r.ok)throw Error();return r.json()});
      if(current!==epoch)return;
      show(model,ids,group?.lines,label);
    }catch{
      if(current===epoch)status.textContent='選択箇所を表示できません。下の読解ガイドを利用できます。';
    }
  });
}
