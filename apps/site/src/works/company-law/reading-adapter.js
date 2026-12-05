window.__3dslReadingState=(()=>{
 const fail=()=>{throw new Error("保存した読解状態を読み込めません。");};
 const object=(v,keys)=>{
  if(!v||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v))||
     Reflect.ownKeys(v).length!==keys.length||Reflect.ownKeys(v).some(k=>!keys.includes(k)||!Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),"value")))fail();
 };
 const list=(v,max)=>{
  if(!Array.isArray(v)||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail();
  for(let i=0;i<v.length;i++){
   const descriptor=Object.getOwnPropertyDescriptor(v,i);
   if(!descriptor||!Object.hasOwn(descriptor,"value"))fail();
  }
 };
 const bool=v=>{if(typeof v!=="boolean")fail();};
 const number=(v,min=-1e9,max=1e9)=>{if(!Number.isFinite(v)||v<min||v>max)fail();};
 const integer=(v,min,max)=>{number(v,min,max);if(!Number.isInteger(v))fail();};
 const text=(v,max)=>{if(typeof v!=="string"||v.length>max)fail();};
 const isRoute=id=>atlas.routes.some(r=>r.id===id);
 const validRoute=id=>{if(!isRoute(id))fail();};
 const validFilter=filter=>{if(!Object.hasOwn(macroLayers,filter))fail();};
 const validSelection=(id,route)=>{
  if(id==="")return;
  const r=atlas.routes.find(r=>r.id===route);
  if(!r?.edges.includes(id)&&!r?.keys.includes(id))fail();
 };
 const buttonSets={
  info:[...$("info34").querySelectorAll("[data-info34]")],
  protect:[...$("protect35").querySelectorAll("[data-pedge35]")],
  residual:[...$("residual36").querySelectorAll("[data-residual36]")],
  weak:[...$("weak35").querySelectorAll("[data-weak-edge]")],
  parts:[...$("macro-parts").querySelectorAll("[data-part-edge38]")],
  branch:[...document.querySelectorAll("[data-panel38] button[data-case38]")],
  family:[...$("families36").querySelectorAll("button[data-case36][data-line36]")],
  guide:[...document.querySelectorAll("button[data-reading-route]")],
  find:[...document.querySelectorAll("button[data-find37]")],
 };
 const sources=['info','protect','residual','weak','parts'];
 const controlIds=["chapter","question32","trace-kind34","trace-case34","trace-target34","residual-group36"];
 const detailsReader=[...document.querySelectorAll("main:not(#trial37) details")].filter(d=>!d.closest("#common-list33"));
 const commonDetail=()=>$("origin33").hidden?null:$("common-list33").querySelector("details");
 const statusLabels=["","同じ根拠線を選択中。","この条件の最初の根拠線を選択中。"];
 const poses=new WeakMap();
 const size=()=>[graph.clientWidth,graph.clientHeight];
 function packPose(pose){
  const frame=poses.get(pose)||{size:lastNormalReaderSize37,baseScale:lastNormalReaderScale37};
  return {camera:{...pose},size:[...frame.size],baseScale:frame.baseScale};
 }
 function admitPose(p){object(p,["camera","size","baseScale"]);object(p.camera,Object.keys(initial));
  number(p.camera.yaw);number(p.camera.pitch,-Math.PI/2,Math.PI/2);number(p.camera.zoom,.1,50);
  number(p.camera.panX);number(p.camera.panY);list(p.size,2);if(p.size.length!==2)fail();p.size.forEach(v=>number(v,1,1e6));number(p.baseScale,1e-8,1e8);
 }
 function getPose(p){const saved={...p.camera};poses.set(saved,{size:[...p.size],baseScale:p.baseScale});return saved;}
 const originPack=o=>o?{pose:packPose(o.camera),selection:o.selection,filter:o.filter,bare:o.bare}:null;
 function validateOrigin(o){
  if(o===null)return;
  object(o,["pose","selection","filter","bare"]);admitPose(o.pose);validFilter(o.filter);
  validSelection(o.selection,"focus_framework");bool(o.bare);
 }
 function sourceIndex(kind,el){if(!el)return null;const index=buttonSets[kind].indexOf(el);if(index<0)fail();return index;}
 function sourceButton(kind,index){if(index===null)return null;const v=buttonSets[kind][index];if(!Number.isInteger(index)||!v)fail();return v;}
 function guideSource(button){
  const index=buttonSets.guide.indexOf(button);
  if(index>=0)return {index,filter:null};
  for(const [filter,rows] of Object.entries(questions33)){
   const i=rows.findIndex(row=>row[0]===button.dataset.readingRoute&&row[1]===button.textContent);
   if(i>=0)return {index:i,filter};
  }
  fail();
 }
 function guideTarget(source,route,hydrate){
  object(source,["index","filter"]);
  if(source.filter===null){
   const b=sourceButton("guide",source.index);
   if(!b||b.dataset.readingRoute!==route)fail();
   return b;
  }
  if(!Object.hasOwn(questions33,source.filter)||!Number.isInteger(source.index))fail();
  const item=questions33[source.filter][source.index];
  if(!item||item[0]!==route)fail();
  if(!hydrate)return;
  const existing=[...$("case-buttons33").children].find(b=>b.textContent===item[1]);
  if(existing)return existing;
  const button=document.createElement("button");
  button.textContent=item[1];button.dataset.readingRoute=item[0];button.dataset.readingAnswer=item[2];
  return button;
 }
 function readControls(){return Object.fromEntries(controlIds.map(id=>[id,id==="trace-target34"&&$("trace-edge34").hidden?"":$(id).value]));}
 function framePack(f){return {id:f.id,selection:f.selection||"",pose:packPose(f.camera)};}
 function validateFrame(f){object(f,["id","selection","pose"]);validRoute(f.id);validSelection(f.selection,f.id);admitPose(f.pose);}
 function unpackFrame(f){return {id:f.id,selection:f.selection,camera:getPose(f.pose)};}
 function capture(){
  const practice=window.companyReadingPractice.capture();
  const currentSize=practice.active?lastNormalReaderSize37:size();
  if(currentSize.some(x=>!x))throw new Error("図の表示が整ってから、もう一度保存してください。");
  const current={
   id:routeId,selection:selection||"",pose:{camera:{...camera},size:currentSize,baseScale:lastNormalReaderScale37},
   bare,macroFilter,lifeLens,jLens,lastLife,lastJustice,viewedCase34,
   origin:originPack(overviewOrigin33),
   history:comparisonHistory.map(framePack),
   branch:branchVisit38?{id:branchVisit38.branch.id,index:branchVisit38.index,source:sourceIndex("branch",branchVisit38.origin)}:null,
   family:familyVisit36?{id:familyVisit36.id,route:familyVisit36.route,source:sourceIndex("family",familyVisit36.origin)}:null,
   pair:familyVisit36&&lastPair37&&familyVisit36.route===lastPair37.current?{previous:lastPair37.previous.dataset.route36,current:lastPair37.current,group:lastPair37.group}:null,
   returns:Object.fromEntries(sources.map((kind,i)=>[kind,sourceIndex(kind,[infoSource34,protectSource35,residualSource36,weakSource35,partsOrigin38][i])])),
   guide:reading29Route&&readingEntry33?{route:reading29Route,source:guideSource(readingEntry33.button),
    entry:framePack({id:readingEntry33.routeId,selection:readingEntry33.selection||"",camera:readingEntry33.camera}),bare:readingEntry33.bare}:null,
   rehearsal:trial35?{index:trial35.index,answered:trial35.answered,first:[...trial35.first],last:trial35.last||"",matched:trial35.matched??false,
    filter:trial35.filter,previous:trial35.previous||"",pose:packPose(trial35.view),bare:trial35.bare}:null,
   search:findRun37?{key:findRun37.key,first:findRun37.first?.id||null,caller:sourceIndex("find",findCaller37),
    saved:{origin:originPack(findRun37.saved.origin),filter:findRun37.saved.filter,bare:findRun37.saved.bare,
      pose:packPose(findRun37.saved.camera),selection:findRun37.saved.selection||""}}:null,
   findings:findRecords37.map(r=>({task:r.task,first:r.first?.id||null,route:r.routeId,
    edge:r.routeId?atlas.routes.find(x=>x.id===r.routeId).edges.find(k=>edgeByKey.get(k).uuid===r.lineId&&r.choice.endsWith(" ／ "+edgeWords34(k))):null})),
   results:!$("find37-tools").hidden&&!$("find37-result").hidden,
   memo:$("find37-note").value,controls:readControls(),edgeList:!$("effect-edges").hidden,
   caseStatus:Math.max(0,statusLabels.indexOf($("case-status34").textContent)),
   scroll:[scrollX,scrollY],details:{reader:detailsReader.map(d=>d.open),common:commonDetail()?.open??null},
  };
  return JSON.parse(JSON.stringify({schema:1,current,practice}));
 }
 function validate(s){
  object(s,["schema","current","practice"]);if(s.schema!==1)fail();
  const c=s.current;
  object(c,["id","selection","pose","bare","macroFilter","lifeLens","jLens","lastLife","lastJustice","viewedCase34","origin","history","branch","family","pair","returns","guide","rehearsal","search","findings","results","memo","controls","edgeList","caseStatus","scroll","details"]);
  validateFrame({id:c.id,selection:c.selection,pose:c.pose});bool(c.bare);validFilter(c.macroFilter);
  if(c.lifeLens!=="全関係"&&!Object.hasOwn(lifeKinds,c.lifeLens)||!["全関係","裁判の効果","申立てと手続"].includes(c.jLens)&&![...$("justice-lens").children].some(b=>b.textContent===c.jLens))fail();
  if(!lifeRows.some(r=>r.id===c.lastLife)||!justiceRows.some(r=>r.id===c.lastJustice))fail();
  if(c.viewedCase34!==""&&(c.viewedCase34!==c.id||!domainGroups34.some(g=>g.cases.some(r=>r.route===c.id))))fail();
  validateOrigin(c.origin);list(c.history,100);c.history.forEach(validateFrame);
  if(c.branch!==null){
   object(c.branch,["id","index","source"]);
   const b=specs38.find(x=>x.id===c.branch.id),button=sourceButton("branch",c.branch.source);
   if(!b||!Number.isInteger(c.branch.index)||b.cases[c.branch.index]?.route!==c.id||!button||!$("panel38-"+b.id).contains(button))fail();
  }
  if(c.family!==null){
   object(c.family,["id","route","source"]);
   const panel=familyPanels36.get(c.family.id),button=sourceButton("family",c.family.source);
   if(!panel||c.family.route!==c.id||!panel.contains(button)||![...panel.querySelectorAll("[data-route36]")].some(row=>row.dataset.route36===c.id))fail();
  }
  if(c.pair!==null){
   object(c.pair,["previous","current","group"]);
   if(!c.family||c.pair.group!==c.family.id||c.pair.current!==c.id||
      ![...familyPanels36.get(c.family.id).querySelectorAll("[data-route36]")].some(row=>row.dataset.route36===c.pair.previous))fail();
  }
  object(c.returns,sources);
  sources.forEach((kind,i)=>{const b=sourceButton(kind,c.returns[kind]);if(b&&b.dataset[["info34","pcase35","residual36","weakRoute","partRoute38"][i]]!==c.id)fail();});
  if(c.guide!==null){
   const g=c.guide;object(g,["route","source","entry","bare"]);validRoute(g.route);validateFrame(g.entry);bool(g.bare);
   guideTarget(g.source,g.route);
   if(c.id!==g.route&&!(g.route==="focus_33_reg_before"&&c.id.startsWith("focus_33_reg_")))fail();
  }
  if(c.rehearsal!==null){
   const q=c.rehearsal;object(q,["index","answered","first","last","matched","filter","previous","pose","bare"]);
   integer(q.index,0,questions35.length);list(q.first,questions35.length);bool(q.answered);bool(q.matched);bool(q.bare);
   validFilter(q.filter);validSelection(q.previous,"focus_framework");admitPose(q.pose);
   q.first.forEach(id=>{if(!edgeByKey.has(id)||!atlas.routes[0].edges.includes(id))fail();});
   if(q.last&&!edgeByKey.has(q.last)||c.id!=="focus_framework"||q.first.length!==q.index+(q.answered?1:0))fail();
  }
  if(c.search!==null){
   const f=c.search;object(f,["key","first","caller","saved"]);if(!Object.hasOwn(findTasks37,f.key)||sourceButton("find",f.caller)?.dataset.find37!==f.key)fail();
   if(f.first!==null)validRoute(f.first);
   object(f.saved,["origin","filter","bare","pose","selection"]);validateOrigin(f.saved.origin);validFilter(f.saved.filter);
   bool(f.saved.bare);admitPose(f.saved.pose);validSelection(f.saved.selection,"focus_framework");
  }
  list(c.findings,100);for(const r of c.findings){
   object(r,["task","first","route","edge"]);if(!Object.hasOwn(findTasks37,r.task))fail();
   if(r.first!==null)validRoute(r.first);
   if(r.route===null){if(r.edge!==null)fail();}
   else{validRoute(r.route);if(!atlas.routes.find(x=>x.id===r.route).edges.includes(r.edge))fail();}
  }
  bool(c.results);if(c.results&&(c.search||!c.findings.length))fail();
  text(c.memo,16000);object(c.controls,controlIds);controlIds.forEach(id=>text(c.controls[id],200));
  for(const id of ["chapter","question32","trace-kind34","residual-group36"])
   if(![...$(id).options].some(o=>o.value===c.controls[id]))fail();
  if(!traces34.some(r=>r.kind===c.controls["trace-kind34"]&&r.route===c.controls["trace-case34"]))fail();
  bool(c.edgeList);integer(c.caseStatus,0,statusLabels.length-1);
  list(c.scroll,2);if(c.scroll.length!==2)fail();c.scroll.forEach(x=>number(x,0));
  object(c.details,["reader","common"]);list(c.details.reader,detailsReader.length);
  if(c.details.reader.length!==detailsReader.length)fail();
  c.details.reader.forEach(bool);if(c.details.common!==null)bool(c.details.common);
  window.companyReadingPractice.validate(s.practice);
 }
 function fitStored(p){
  const previous=camera;
  camera={...p.camera};
  try{
   const baseScale=draw();
   if(!Number.isFinite(baseScale)||baseScale<=0)fail();
   const ratio=baseScale/p.baseScale;
   return {...p.camera,panX:p.camera.panX*ratio,panY:p.camera.panY*ratio};
  }finally{camera=previous;}
 }
 function restoreOrigin(o){
  if(!o)return null;
  overviewOrigin33=null;setRoute("focus_framework",true);
  macroFilter=o.filter;selection=o.selection;bare=o.bare;summary();camera=fitStored(o.pose);draw();rememberOverview33();
  return overviewOrigin33;
 }
 function applySaved(s){
  const c=s.current;
  window.companyReadingPractice.clear();
  stopReading29();readingEntry33=null;trial35=null;findRun37=null;
  document.body.classList.remove("find37-active");
  $("find37-tools").hidden=true;
  $("find37-search").hidden=$("find37-result").hidden=true;
  overviewOrigin33=null;branchVisit38=null;familyVisit36=null;lastPair37=null;comparisonHistory.length=0;
  const searchOrigin=c.search?restoreOrigin(c.search.saved.origin):null;
  const origin=restoreOrigin(c.origin);
  overviewOrigin33=null;
  lifeLens=c.lifeLens;jLens=c.jLens;macroFilter=c.macroFilter;
  setRoute(c.id,true);
  overviewOrigin33=origin;selection=c.selection;bare=c.bare;camera={...c.pose.camera};
  viewedCase34=c.viewedCase34;lastLife=c.lastLife;lastJustice=c.lastJustice;
  comparisonHistory.splice(0,comparisonHistory.length,...c.history.map(unpackFrame));
  legalOrigin=comparisonHistory.at(-1)||null;legalVisible="";
  if(c.branch)branchVisit38={branch:specs38.find(x=>x.id===c.branch.id),index:c.branch.index,origin:sourceButton("branch",c.branch.source)};
  if(c.family)familyVisit36={id:c.family.id,route:c.family.route,origin:sourceButton("family",c.family.source)};
  if(c.pair)lastPair37={previous:familyRows36().find(r=>r.dataset.route36===c.pair.previous),current:c.pair.current,group:c.pair.group};
  [infoSource34,protectSource35,residualSource36,weakSource35,partsOrigin38]=sources.map(kind=>sourceButton(kind,c.returns[kind]));
  [$("info-return34"),$("protect-return35"),$("residual-return36"),$("weak-return35"),partsBack38].forEach((button,i)=>button.hidden=c.returns[sources[i]]===null);
  if(partsOrigin38)partsBack38.textContent="全8編の表の第"+partsOrigin38.dataset.part38+"編に戻る";
  if(c.guide){
   const button=guideTarget(c.guide.source,c.guide.route,true),entry=unpackFrame(c.guide.entry),hostId=c.guide.source.filter?"case-buttons33":button.parentElement?.closest("[id]")?.id||"";
   readingEntry33={button,hostId,routeId:entry.id,selection:entry.selection,camera:entry.camera,bare:c.guide.bare};
   reading29Route=c.guide.route;document.body.classList.add("reading29-active");$("reading29").hidden=false;
   $("reading29-exit").textContent=hostId==="reading29-menu"?"設問一覧に戻る":"設問の入口に戻る";
   $("reading29-question").textContent=button.textContent;$("reading29-answer").querySelector("p").textContent=button.dataset.readingAnswer;
  }
  if(c.rehearsal){
   const q=c.rehearsal;
   trial35={index:q.index,answered:q.answered,first:[...q.first],last:q.last,matched:q.matched,filter:q.filter,previous:q.previous,view:getPose(q.pose),bare:q.bare};
   graph.closest(".stage").before($("read35"));
  }
  const first=id=>id?{id,title:atlas.routes.find(r=>r.id===id).title}:null;
  if(c.search){
   const f=c.search;
   findCaller37=sourceButton("find",f.caller);
   findRun37={key:f.key,first:first(f.first),saved:{origin:searchOrigin,memory:null,filter:f.saved.filter,bare:f.saved.bare,boundary:false,
    camera:getPose(f.saved.pose),selection:f.saved.selection}};
   document.body.classList.add("find37-active");$("find37-tools").hidden=$("find37-search").hidden=false;
   $("find37-question").textContent=findTasks37[f.key].question;
  }
  findRecords37.length=0;
  for(const r of c.findings){
   const edge=r.edge&&edgeByKey.get(r.edge),task=findTasks37[r.task],matched=edge?.uuid===edgeByKey.get(task.edge).uuid;
   findRecords37.push({task:r.task,first:first(r.first),attempt:1+findRecords37.filter(x=>x.task===r.task).length,
    routeId:r.route,lineId:edge?edge.uuid:null,choice:edge?atlas.routes.find(x=>x.id===r.route).title+" ／ "+edgeWords34(r.edge):"見つけられない",
    status:!edge?"見つけられない":matched?"指定した根拠と一致":"別の線：確認対象"});
  }
  $("find37-history").hidden=!findRecords37.length;
  if(c.results)showFindResults37();
  $("find37-note").value=c.memo;
  $("contrast").setAttribute("aria-pressed",String(bare));
  summary();syncOrigin33(routeId==="focus_framework");camera=fitStored(c.pose);draw();
  for(const id of controlIds){
   const select=$(id),v=c.controls[id];
   if(![...select.options].some(o=>o.value===v)&&v!=="")fail();
   select.value=v;
   if(select.selectedIndex>=0)select.dispatchEvent(new Event("change"));
  }
  if(c.caseStatus){const status=$("case-status34");status.textContent=statusLabels[c.caseStatus];status.dataset.forSelection=selection;}
  $("effect-edges").hidden=!c.edgeList;$("l19-edge-toggle").setAttribute("aria-expanded",String(c.edgeList));
  detailsReader.forEach((d,i)=>d.open=c.details.reader[i]);
  if(c.details.common!==null){const disclosure=commonDetail();if(!disclosure)fail();disclosure.open=c.details.common;}
  window.companyReadingPractice.apply(s.practice);
  window.scrollTo(...c.scroll);
 }
 window.companyReadingPose37={remember(pose){poses.set(pose,{size:[...lastNormalReaderSize37],baseScale:lastNormalReaderScale37});return pose;},resume(pose){
  const saved=poses.get(pose);
  if(!saved||size().some(x=>!x))return {...pose};
  return fitStored({camera:pose,...saved});
 }};
 function captureReading(){
  const main=capture();
  if($("detailed").hidden)return main;
  return companyDetailConnection.capture().then(detail=>({...main,schema:2,detail}));
 }
 async function applyReading(main,detail){
  if(!$("detailed").hidden)closeDetailed(false);
  applySaved(main);
  if(detail===null)return;
  openDetailed(undefined,undefined,false);
  if(await companyDetailConnection.restore(detail)!==true)fail();
 }
 async function restoreDetail(main,detail){
  const wasInert=document.body.inert;
  document.body.inert=true;
  try{
   const before=await captureReading();
   try{await applyReading(main,detail);return true;}
   catch(error){await applyReading(before,before.detail??null);throw error;}
  }finally{document.body.inert=wasInert;}
 }
 return Object.freeze({capture:captureReading,restore(s){
  const hasDetail=s?.schema===2;
  if(hasDetail){
   object(s,["schema","current","practice","detail"]);
   if(!s.detail || typeof s.detail!=="object" || Array.isArray(s.detail))fail();
  }
  const main=hasDetail?{schema:1,current:s.current,practice:s.practice}:s;
  validate(main);
  const saved=JSON.parse(JSON.stringify(main));
  if(hasDetail || !$("detailed").hidden)return restoreDetail(saved,hasDetail?JSON.parse(JSON.stringify(s.detail)):null);
  const before=capture();
  const wasInert=document.body.inert;
  document.body.inert=true;
  try{
   try{applySaved(saved);return true;}catch(error){applySaved(before);throw error;}
  }finally{document.body.inert=wasInert;}
 }});
})();
