// Selected reading information must not reframe the rendered diagram.
// Run on built public assets with the ordinary browser harness, or supply
// VIEWER_SELECTION_DIST and VIEWER_SELECTION_HARNESS for an isolated replay.
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const { serveBuild, waitFor, withBrowser } = await import(process.env.VIEWER_SELECTION_HARNESS
  ? pathToFileURL(path.resolve(process.env.VIEWER_SELECTION_HARNESS)).href : './site-browser.mjs');
const dist = process.env.VIEWER_SELECTION_DIST ? path.resolve(process.env.VIEWER_SELECTION_DIST)
  : fileURLToPath(new URL('../../dist/', import.meta.url));
const reportPath = process.env.VIEWER_SELECTION_REPORT;
const baseline = process.env.VIEWER_SELECTION_BASELINE_REPORT
  ? JSON.parse(await readFile(process.env.VIEWER_SELECTION_BASELINE_REPORT, 'utf8')) : null;
const fixtures = new Map();
const modelPath = '/_data/library/26122003/model.3dss.json';
const source = JSON.parse(await readFile(path.join(dist, modelPath.slice(1)), 'utf8'));
const comparison = source.comparisons[0];
assert(comparison.cases.length >= 2);
const relatedRefs = new Set(source.lines.flatMap(l => [l.appearance?.end_a?.ref, l.appearance?.end_b?.ref]).filter(Boolean));
const targets = source.points.filter(p=>comparison.cases[0].element_refs.includes(p.meta.uuid) && relatedRefs.has(p.meta.uuid));
assert(targets.length, 'fixture has a point of comparison with recorded connections');
const selected = targets[0].meta.uuid;
const longModel = structuredClone(source);
const longPoint = longModel.points.find(p => p.meta.uuid===selected);
longPoint.signification.name = '長い選択名の折返し・操作到達性検査'.repeat(6);
longPoint.appearance.marker.text.content = longPoint.signification.name;
fixtures.set('/long-selection.3dss.json', Buffer.from(JSON.stringify(longModel)));
const allContexts = [
  {name:'reader-1280',width:1280,height:900,model:'/long-selection.3dss.json',source:longModel},
  {name:'reader-390',width:390,height:844,model:'/long-selection.3dss.json',source:longModel},
  {name:'reader-650',width:650,height:844,model:'/long-selection.3dss.json',source:longModel},
  {name:'reader-651',width:651,height:844,model:'/long-selection.3dss.json',source:longModel},
  {name:'host-1280',width:1280,height:900,model:modelPath,source,host:true},
  {name:'host-390',width:390,height:844,model:modelPath,source,host:true},
];
const requested = process.env.VIEWER_SELECTION_CONTEXTS?.split(',');
const contexts = requested ? allContexts.filter(c=>requested.includes(c.name)) : allContexts.slice(0,4);
assert(contexts.length);
for(const c of contexts.filter(c=>!c.host)){
  const q = new URLSearchParams({model:c.model,debugPose:'1'});
  fixtures.set('/selection-viewport-'+c.name+'.html',Buffer.from('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}</style><iframe title="Reader" id="test-reader" src="/preview-reconstruction/contract_viewer/reader.html?'+q.toString().replaceAll('&','&amp;')+'"></iframe>'));
}
const privateRoot = process.env.VIEWER_SELECTION_PRIVATE_DIR;
const privateCases = [];
if(privateRoot) {
  const scan = async root => {
    for (const e of await readdir(root,{withFileTypes:true})) {
      const p=path.join(root,e.name);
      if(e.isDirectory()) await scan(p);
      else if(e.isFile()&&e.name.endsWith('.DRAFT.3dss.json')){
        const bytes=await readFile(p), d=JSON.parse(bytes);
        const id='private-'+String(privateCases.length+1).padStart(2,'0'), model='/'+id+'.3dss.json';
        if(!d.points?.length) throw Error(id+' no points');
        fixtures.set(model,bytes);
        privateCases.push({name:id,model,source:d});
      }
    }
  };
  await scan(path.resolve(privateRoot)); assert.equal(privateCases.length,37,'expected recorded private matrix count');
}
const shell = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}</style><iframe title="Reader" id="test-reader" src="/preview-reconstruction/contract_viewer/reader.html?debugPose=1"></iframe>';
fixtures.set('/selection-viewport-matrix.html',Buffer.from(shell));
const server=await serveBuild(fixtures,dist);
const report={contexts:[],matrix:[],failures:[],assertions:0,limits:{rectCss:.1,camera:1e-7,projectedCss:.5}};
function verify(ok,label,detail) {
  report.assertions++;
  if(!ok) {report.failures.push({label,detail});console.log('[FAIL]',label,JSON.stringify(detail));}
}
const delta=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const flatten=o=>o&&typeof o==='object'?Object.keys(o).sort().flatMap(k=>flatten(o[k])):[o];
function stable(a,b,label,{camera=true}={}){
  const rect=delta(a.rect,b.rect), stage=delta(a.stage,b.stage), root=delta(a.root,b.root);
  const renderSize=delta(a.renderSize,b.renderSize);
  verify(Math.max(rect,stage,root,renderSize)<=report.limits.rectCss,label+' canvas/root/stage-size',{before:a.rect,after:b.rect,rect,stage,root,renderSize});
  if(camera) {
    const x=flatten(a.camera), y=flatten(b.camera);
    const change=x.length===y.length?Math.max(...x.map((v,i)=>typeof v==='number'&&typeof y[i]==='number'?Math.abs(v-y[i]):v===y[i]?0:Infinity)):Infinity;
    verify(change<=report.limits.camera,label+' camera',{change});
    const common=a.projected.filter(p=>b.projected.some(q=>q.uuid===p.uuid));
    const moved=common.map(p=>{const q=b.projected.find(q=>q.uuid===p.uuid);return Math.hypot(p.x-q.x,p.y-q.y);});
    verify(common.length>0&&Math.max(...moved)<=report.limits.projectedCss,label+' renderer projected coordinates',{common:common.length,maxCss:Math.max(...moved)});
    return {rect,stage,root,renderSize,camera:change,maxProjected:Math.max(...moved),common:common.length};
  }
  return {rect,stage,root,renderSize};
}
function compactRecord(a){
  // Geometry and camera only; private matrix outputs never copy selected names,
  // UUIDs, coordinates of private original objects or original buffers.
  return {rect:a.rect,root:a.root,stage:a.stage,renderSize:a.renderSize};
}
async function guard(page) {
  const errors=[], denied=[];
  page.events.addEventListener('Fetch.requestPaused', ({detail})=>{
    const url=detail.request.url;
    const allowed=url.startsWith(server.origin+'/');
    if(!allowed)denied.push(new URL(url).origin);
    page.cmd(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId:detail.requestId}:{requestId:detail.requestId,errorReason:'BlockedByClient'}).catch(e=>errors.push(e.message));
  });
  await page.cmd('Fetch.enable',{patterns:[{urlPattern:'http://*'},{urlPattern:'https://*'}]});
  return {errors,denied};
}
function transitory(e){return /Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id|Cannot find default execution context|context.*navigat/i.test(e.message);}
async function runContext(page,ctx,{matrix=false,reuse=false}={}){
  const label=ctx.name+'/'+ctx.width;
  const evaluate=code=>page.evaluate(`(async()=>{const f=document.getElementById('app-viewer-iframe')||document.getElementById('test-reader'),w=f.contentWindow,d=f.contentDocument,D=w.viewerDiagnostics,$=s=>d.querySelector(s); ${code}})()`);
  const nav=ctx.host ? server.origin+'/app/viewer/?'+new URLSearchParams({model:ctx.model,debugPose:'1'}):server.origin+(matrix?'/selection-viewport-matrix.html':'/selection-viewport-'+ctx.name+'.html');
  await page.cmd('Emulation.setDeviceMetricsOverride',{width:ctx.width,height:ctx.height,deviceScaleFactor:1,mobile:ctx.width<=650});
  if(!reuse){
    const n=await page.cmd('Page.navigate',{url:nav});assert(!n.errorText,label+' navigation failed');
    await waitFor(async()=>{try{return await page.evaluate('location.href==='+JSON.stringify(nav)+'&&!!(document.getElementById("app-viewer-iframe")||document.getElementById("test-reader"))?.contentWindow?.viewerDiagnostics')}catch(e){if(transitory(e))return false;throw e}},label+' reader',45000);
  }
  if(matrix) {
    const bytes=fixtures.get(ctx.model).toString('utf8');
    const opened= await evaluate('await w.viewerBootReady;return D.openText('+JSON.stringify(bytes)+',"selection-matrix.3dss.json");');
    assert(opened.ok,label+' private sample open failed');
  } else {
    const opened=await evaluate('return w.viewerBootReady;');assert(opened?.ok,label+' public fixture open failed');
  }
  await waitFor(async()=>evaluate('return !!D.snapshot().camera&&!D.snapshot().loading;'),label+' ready',45000);
  const initialState=await evaluate('return D.snapshot();');
  const frame=initialState.frame;
  const visible=ctx.source.points.filter(p=>!p.appearance?.frames?.length||p.appearance.frames.includes(frame));
  assert(visible.length,label+' visible points');
  const ids=visible.slice(0,8).map(p=>p.meta.uuid);
  const pick=matrix?ids[0]:selected;
  const inspect=async()=>{
    return evaluate(`await new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r))));
      const rect=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height]};
      const pose=await new Promise((resolve,reject)=>{
        const requestId='viewport-regression-'+Math.random();
        const t=setTimeout(()=>{removeEventListener('message',listener);reject(new Error('renderer pose timeout'));},15000);
        function listener(event){if(event.source!==w||event.origin!==location.origin||event.data?.type!=='3DSL_DEBUG_POSE'||event.data.requestId!==requestId)return;
          clearTimeout(t);removeEventListener('message',listener);resolve(event.data.snapshot);}
        addEventListener('message',listener);
        w.postMessage({type:'3DSL_GET_DEBUG_POSE',requestId,uuids:${JSON.stringify(ids)}},location.origin);
      });
      if(!pose?.items?.length)throw Error('no rendered projection samples');
      const r=rect($('#viewer-canvas')),s=D.snapshot(),stage=$('#reading-layout');
      return {rect:r,root:rect($('#viewer-root')),stage:rect(stage),renderSize:[pose.size.wCss,pose.size.hCss],camera:s.camera,
        projected:pose.items.filter(p=>p.screen&&Number.isFinite(p.screen.x)&&Number.isFinite(p.screen.y)).map(p=>({uuid:p.uuid,x:r[0]+p.screen.x,y:r[1]+p.screen.y})),selected:s.selectedId,scope:s.scope,
        compact:d.body.classList.contains('is-compact'),selectionHidden:$('#reading-selection').hidden,comparison:s.comparisonFocus,infoOpen:s.infoOpen};`);
  };
  const initial=await inspect();
  assert(initial.rect[2]>0&&initial.rect[3]>0&&initial.projected.length>0,label+' incorrect initial viewport');
  verify(initial.compact===(ctx.width<=650),label+' compact breakpoint',{compact:initial.compact,width:ctx.width});
  const prev=baseline?.[matrix?'matrix':'contexts']?.find(c=>c.label===label);
  if(baseline)verify(!!prev&&delta(prev.initial.rect,initial.rect)<=report.limits.rectCss,label+' initial viewport unchanged from old',{old:prev?.initial.rect,new:initial.rect});
  const summary={label,initial:compactRecord(initial),steps:[]};
  if(process.env.VIEWER_SELECTION_INITIAL_ONLY==='1')return summary;
  const measure=async(before,name,{camera=true}={})=>{
    const current=await inspect();summary.steps.push({name,...compactRecord(current),deltas:stable(before,current,label+' '+name,{camera})});
    return current;
  };
  const select=id=>evaluate('return D.select('+JSON.stringify(id)+');');
  const scope=s=>evaluate('return D.setScope('+JSON.stringify(s)+');');
  const click=sel=>evaluate('const e=$('+JSON.stringify(sel)+');if(!e)throw Error("missing control");e.click();');
  const waitState=expression=>waitFor(()=>evaluate('return Boolean('+expression+');'),label+' state '+expression,30000);
  const reachable=async(selector)=>{
    const info=await evaluate(`const b=$(${JSON.stringify(selector)}),r=b?.getBoundingClientRect();if(!r||r.width<=0||r.height<=0)return {ok:false};const x=r.left+r.width/2,y=r.top+r.height/2,t=d.elementFromPoint(x,y);return {ok:b.contains(t)&&x>=0&&x<w.innerWidth&&y>=0&&y<w.innerHeight,width:r.width,height:r.height};`);
    verify(info.ok,label+' reachable '+selector,info);
  };
  for(const adjusted of (matrix?[false]:[false,true])) {
    if(adjusted)await evaluate('await D.cameraZoom(-.15);await D.cameraOrbit(.12,-.08);');
    const before=await inspect(), suffix=adjusted?' adjusted':' initial';
    await select(pick);
    const picked=await measure(before,'select'+suffix);
    assert(picked.selected===pick,label+' select applied');
    verify(!picked.selectionHidden,label+' selection visible');
    if(!matrix)await reachable('#reading-selection-info');
    await scope('related');
    const related=await measure(before,'related'+suffix);assert(related.scope==='related',label+' related applied');
    await scope('all');await measure(before,'all'+suffix);
    if(!matrix){
      // Explore is explicitly allowed to refit; back must restore the exact
      // prior camera and projection. This is distinct from selecting a point.
      const selectedBefore=await inspect();
      await evaluate('return D.explore('+JSON.stringify(pick)+');');
      await measure(selectedBefore,'explicit explore viewport only'+suffix,{camera:false});
      assert(await evaluate('return D.back();'),label+' back restored');
      await measure(selectedBefore,'explore back'+suffix);
      // Comparison controls live in the actual reading information panel.
      // Use the selected object's case buttons, not a new diagnostics hook.
      if(before.compact) {await click('#reading-selection-info');await waitState('d.body.dataset.readingPanel==="info"');await measure(before,'information panel'+suffix);}
      await evaluate('const details=[...d.querySelectorAll("#contract-info details")].find(d=>d.querySelector("summary")?.textContent==="条件違いの比較");if(!details)throw Error("missing comparison details");details.open=true;');
      await waitState('[...d.querySelectorAll(".comparison-focus")].some(x=>x.dataset.comparisonId==='+JSON.stringify(comparison.id)+')');
      const selector='[data-comparison-id="'+comparison.id+'"][data-comparison-case="0"]';
      await click(selector);await waitState('D.snapshot().comparisonFocus?.comparisonId==='+JSON.stringify(comparison.id));
      await measure(before,'comparison focus'+suffix);
      await reachable('#reading-comparison-clear');
      if(!before.compact) {
        // Hide the side panel intentionally. Width change is expected only for
        // this explicit operation, not for scope or comparison clear.
        await click('#reading-info-toggle');await waitState('!D.snapshot().infoOpen');
        const hidden=await inspect();
        await reachable('#reading-comparison-clear');
        await scope('related');await measure(hidden,'hidden panel related'+suffix);await scope('all');
        await click('#reading-comparison-clear');await waitState('!D.snapshot().comparisonFocus');
        await measure(hidden,'hidden panel comparison clear'+suffix);
        await click('#reading-info-toggle');await waitState('D.snapshot().infoOpen');
        await measure(before,'panel reopen'+suffix);
      } else {
        // Confirm a visible, keyboard-focusable clear control; exercise its
        // actual pointer activation rather than guessing how CDP Enter routes
        // focus into a nested browsing context on mobile viewport emulation.
        await evaluate('w.focus();$("#reading-comparison-clear").focus();');
        const target=await evaluate('const b=$("#reading-comparison-clear"),r=b.getBoundingClientRect(),fr=f.getBoundingClientRect();return {active:d.activeElement?.id,tabIndex:b.tabIndex,x:fr.left+r.left+r.width/2,y:fr.top+r.top+r.height/2};');
        verify(target.active==='reading-comparison-clear'&&target.tabIndex===0,label+' clear keyboard focusable',{active:target.active,tabIndex:target.tabIndex});
        await page.cmd('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:target.x,y:target.y});
        await page.cmd('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:target.x,y:target.y});
        await waitState('!D.snapshot().comparisonFocus');await measure(before,'pointer clear'+suffix);
        const focused=await evaluate('return d.activeElement?.id;');verify(focused==='viewer-canvas',label+' canvas focus restored',{focused});
      }
    }
    await select(null);
    const released=await measure(before,'selection release'+suffix);
    assert(released.selected===null,label+' selection cleared');
    verify(released.selectionHidden,label+' selection hidden after release');
  }
  if(!matrix) {
    // Exercise the actual search form and result links. Opening search results
    // and selecting from them must not change the projection or implicitly
    // reopen a side panel the reader chose to close.
    for(const hideInfo of (initial.compact?[false]:[false,true])) {
      await select(null);
      if(!initial.compact) {
        const open=await evaluate('return D.snapshot().infoOpen;');
        if(open===hideInfo){await click('#reading-info-toggle');await waitState('D.snapshot().infoOpen==='+String(!hideInfo));}
      }
      const fixed=await inspect();
      if(initial.compact){await click('#reading-tab-find');await waitState('d.body.dataset.readingPanel==="find"');await measure(fixed,'search panel opened');}
      const query=pick;
      await evaluate('$("#reading-search").value='+JSON.stringify(query)+';$("#reading-search-button").click();');
      await waitState('D.snapshot().query==='+JSON.stringify(query)+'&&$("#reading-results").open&&!!$(".result-button")');
      await measure(fixed,'search results open '+hideInfo);
      const row=await evaluate('return [...d.querySelectorAll(".result-button")].find(e=>e.textContent.includes('+JSON.stringify(pick)+'))?.textContent||"";');
      assert(row.includes(pick),label+' result found');
      await evaluate('[...d.querySelectorAll(".result-button")].find(e=>e.textContent.includes('+JSON.stringify(pick)+')).click();');
      await waitState('D.snapshot().selectedId==='+JSON.stringify(pick)+(initial.compact?'&&d.body.dataset.readingPanel==="diagram"':''));
      const result=await measure(fixed,'search result selected '+hideInfo);
      verify(result.infoOpen===!hideInfo,label+' search does not change explicit info visibility',{hideInfo,infoOpen:result.infoOpen});
      await reachable('#reading-selection-info');
      if(hideInfo) {
        // Selection/deselection without search must also retain hidden info.
        // If old behavior already reopened it, re-close before the remainder
        // so the failed contract is recorded but all paths still execute.
        if(result.infoOpen){await click('#reading-info-toggle');await waitState('!D.snapshot().infoOpen');}
        const hidden=await inspect();
        await select(null);
        const cleared=await measure(hidden,'hidden info deselect');
        verify(!cleared.infoOpen,label+' hidden info remains hidden on release');
        if(cleared.infoOpen){await click('#reading-info-toggle');await waitState('!D.snapshot().infoOpen');}
        const unselected=await inspect();
        await select(pick);
        const reselected=await measure(unselected,'hidden info select');
        verify(!reselected.infoOpen,label+' hidden info remains hidden on selection');
        if(reselected.infoOpen){await click('#reading-info-toggle');await waitState('!D.snapshot().infoOpen');}
        const closed=await inspect();
        await click('#reading-selection-info');await waitState('D.snapshot().infoOpen');
        const opened=await inspect();
        verify(JSON.stringify(opened.camera)===JSON.stringify(closed.camera),label+' explicit detail opens without changing camera');
      }
      await select(null);
      // Leave the UI in its ordinary collapsed result list for the next test.
      await evaluate('$("#reading-results").open=false;');
    }
  }
  const raw=await evaluate('return D.rawSnapshot();');
  verify(JSON.stringify(raw)===JSON.stringify(ctx.source),label+' original preserved');
  console.log('[CASE]',label,JSON.stringify({initial:summary.initial.rect,steps:summary.steps.length,select:summary.steps[0]?.rect,selectedDelta:summary.steps[0]?.deltas.maxProjected}));
  return summary;
}
try{
  if(process.env.VIEWER_SELECTION_MATRIX_ONLY!=='1'){
    // A fresh browser for each width; reuse in the breadth matrix below.
    for(const ctx of contexts) await withBrowser(async page=>{
      const g=await guard(page);
      try {report.contexts.push(await runContext(page,ctx));}
      catch(error){report.failures.push({label:ctx.name,error:String(error)});console.error('[ERROR]',ctx.name,String(error));}
      verify(!g.errors.length,ctx.name+' network guard',g.errors);
      if(reportPath)await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
    });
  }
  if(privateCases.length){
    const widths=(process.env.VIEWER_SELECTION_MATRIX_WIDTHS||'1280,390').split(',').map(Number);
    for(const width of widths)await withBrowser(async page=>{
      const g=await guard(page);
      for(const [i,c] of privateCases.entries()){
        try{report.matrix.push(await runContext(page,{...c,width,height:width===390?844:900},{matrix:true,reuse:i>0}));}
        catch(error){report.failures.push({label:c.name+'/'+width,error:String(error)});console.error('[ERROR]',c.name+'/'+width,String(error));}
        if(reportPath)await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
      }
      verify(!g.errors.length,'matrix network guard '+width,g.errors);
    });
  }
}finally{
  report.status=report.failures.length?'FAIL':'PASS';
  if(reportPath)await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
  console.log('[viewer-selection-viewport]',JSON.stringify({status:report.status,assertions:report.assertions,failed:report.failures.length,public:report.contexts.length,matrix:report.matrix.length}));
  await server.close();
}
if(report.failures.length)process.exitCode=1;
