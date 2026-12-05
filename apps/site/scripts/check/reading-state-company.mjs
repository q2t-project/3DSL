import assert from 'node:assert/strict';

import { waitFor } from './site-browser.mjs';

export const companyReadingStateCase = {
  id:'26120302',
  view:`(() => {
    const plot=document.querySelector('#plot'),c=structureDiagnostics.snapshot();
    const line=plot.querySelector('g[data-edge] > polyline');
    return {selection:c.selection,route:c.routeId,reading:c.routeId.startsWith('focus_life_')?lifeLens:null,angle:[c.camera.yaw,c.camera.pitch],
      center:[],scale:lastNormalReaderScale37*c.camera.zoom,fit:lastNormalReaderScale37,pan:[c.camera.panX,c.camera.panY],
      width:plot.clientWidth,height:plot.clientHeight,edge:line.parentElement.dataset.edge,point:line.getAttribute('points').split(/[ ,]/).slice(0,2).map(Number),
      title:document.querySelector('#name').textContent};
  })()`,
  initial:`(() => {
    const a=window.structureDiagnostics?.snapshot();
    return a?.routeId==='focus_framework' && !a.selection && a.camera.zoom===1 && macroFilter==='全関係';
  })()`,
  layout:`(() => {
    const plot=document.querySelector('#plot');
    const line=plot?.querySelector('g[data-edge] > polyline');
    const view=plot?.viewBox.baseVal;
    const width=plot?.clientWidth||0,height=plot?.clientHeight||0;
    const first=line?.getAttribute('points')?.split(/[ ,]/).slice(0,2).map(Number);
    return {ready:!!window.__3dslReadingState&&width>0&&height>0&&view.width===width&&view.height===height&&
      first?.length===2&&first.every(Number.isFinite),width,height};
  })()`,
  async setup({click,choose,evaluate,settle}){
    await click('#life-open');
    await choose('#life-mode','focus_life_split');
    await click('#life-lens button:nth-child(3)');
    const point=await evaluate(`[...document.querySelector('#selection').options].find(o=>o.value&&
      document.querySelector('#plot g[data-key="'+CSS.escape(o.value)+'"]')).value`);
    await choose('#selection',point);
    await click('#life-matrix > summary');
    await click('#focus-selection');
    await click('#in');
    await settle();
  }
};

export async function checkCompanyReadingState({page,width,go,click,choose,settle}) {
  const evaluate=expression=>page.evaluate(expression);
  const capture=()=>evaluate('window.__3dslReadingState.capture()');
  const apply=saved=>evaluate('window.__3dslReadingState.restore('+JSON.stringify(saved)+')');
  const nav=async()=>{
    await go(page,'/library/26120302/read/');
    await waitFor(async()=> (await evaluate(companyReadingStateCase.layout))?.ready,'company reader layout at '+width+'px');
    await settle();
  };
  const activate=async(selector,expression)=>{
    await click(page,selector);
    await waitFor(()=>evaluate(expression),selector+' at '+width+'px');
    await settle();
  };
  const unpack=async saved=>{await nav();assert.equal(await apply(saved),true);await settle();return capture();};

  await nav();
  const overviewView=await evaluate(companyReadingStateCase.view);
  await companyReadingStateCase.setup({click:selector=>click(page,selector),choose,evaluate,settle});
  const opened=await capture(),view=await evaluate(companyReadingStateCase.view);
  assert.equal(opened.current.id,'focus_life_split');
  assert.equal(opened.current.lifeLens,'Cへの債務');
  assert(opened.current.selection);
  assert.equal(opened.current.origin.filter,'全関係');
  const restored=await unpack(opened);
  assert.deepEqual(await evaluate(companyReadingStateCase.view),view);
  assert.deepEqual(restored.current.origin,opened.current.origin);
  assert(await evaluate('document.querySelector("#life-matrix").open && !document.querySelector("#origin33").hidden'));
  const other=width===360?1280:360;
  try{
    await page.cmd('Emulation.setDeviceMetricsOverride',{width:other,height:800,deviceScaleFactor:1,mobile:other===360});
    const adapted=await unpack(opened),resized=await evaluate(companyReadingStateCase.view);
    assert.equal(adapted.current.id,opened.current.id);
    assert.equal(adapted.current.selection,opened.current.selection);
    assert.equal(adapted.current.lifeLens,opened.current.lifeLens);
    assert.deepEqual(resized.angle,view.angle);
    assert.notEqual(resized.width,view.width);
    assert.equal(resized.edge,view.edge);
    const ratio=adapted.current.pose.baseScale/opened.current.pose.baseScale;
    const center=[resized.width/2,resized.height/2],previousCenter=[view.width/2,view.height/2];
    assert(Math.abs(resized.scale-view.scale*ratio)<1e-6);
    resized.pan.forEach((pan,i)=>assert(Math.abs(pan-view.pan[i]*ratio)<1e-6));
    resized.point.forEach((point,i)=>assert(Math.abs(point-center[i]-(view.point[i]-previousCenter[i])*ratio)<1e-6,
      'the same projected endpoint follows the actual fit scale across widths'));
    await activate('#return33','structureDiagnostics.snapshot().routeId==="focus_framework"');
    const returned=await evaluate(companyReadingStateCase.view);
    assert.equal(returned.selection,overviewView.selection);
    assert.deepEqual(returned.angle,overviewView.angle);
    assert.equal(returned.edge,overviewView.edge);
    const r=returned.fit/overviewView.fit;
    const returnedCenter=[returned.width/2,returned.height/2],initialCenter=[overviewView.width/2,overviewView.height/2];
    returned.point.forEach((point,i)=>assert(Math.abs(point-returnedCenter[i]-(overviewView.point[i]-initialCenter[i])*r)<1e-6,
      'the overview return keeps the original endpoint under the new fit scale'));
  }finally{
    await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width===360});
  }
  await unpack(opened);
  assert.deepEqual(await evaluate(companyReadingStateCase.view),view);
  await activate('#return33','structureDiagnostics.snapshot().routeId==="focus_framework"');
  assert.deepEqual(await evaluate(companyReadingStateCase.view),overviewView);

  assert.deepEqual(await evaluate(`(() => {
    const api=window.__3dslReadingState,before=api.capture();
    const sparse=structuredClone(before);delete sparse.current.pose.size[0];
    const hidden=structuredClone(before);Object.defineProperty(hidden.current.pose,'hidden',{value:true});
    const broken=[sparse,hidden,{...before,schema:9}, {...before,current:{...before.current,macroFilter:'unknown'}},
      {...before,current:{...before.current,selection:'invalid edge'}},
      {...before,practice:{...before.practice,active:true}}];
    const rejected=broken.every(state=>{try{api.restore(state);return false}catch{return true}});
    return {rejected,unchanged:JSON.stringify(api.capture())===JSON.stringify(before)};
  })()`),{rejected:true,unchanged:true});

  await activate('#detail','!document.querySelector("#detailed").hidden');
  assert.deepEqual(await evaluate(`(() => {
    const api=window.__3dslReadingState,saved=${JSON.stringify(opened)};
    const detail=document.querySelector('#frame-slot iframe'), before=structureDiagnostics.snapshot();
    const messages=[()=>api.capture(),()=>api.restore(saved)].map(run=>{try{run();return ''}catch(e){return e.message}});
    return {messages,kept:document.querySelector('#frame-slot iframe')===detail && !document.querySelector('#detailed').hidden &&
      JSON.stringify(before)===JSON.stringify(structureDiagnostics.snapshot())};
  })()`),{messages:Array(2).fill('「条文と制度」を閉じてから読解状態を保存・復元してください。'),kept:true});
  await activate('#back','document.querySelector("#detailed").hidden');

  await activate('#reading29-menu > summary','document.querySelector("#reading29-menu").open');
  await activate('#read35-begin','!document.querySelector("#read35").hidden');
  await choose('#read35-pick','mk_l');
  await activate('#read35-check','!document.querySelector("#read35-next").hidden');
  const rehearsal=await capture();
  const rehearsalResult=await evaluate('document.querySelector("#read35-result").textContent');
  const restoredRehearsal=await unpack(rehearsal);
  assert.deepEqual(restoredRehearsal.current.rehearsal,rehearsal.current.rehearsal);
  assert.equal(await evaluate('document.querySelector("#read35-result").textContent'),rehearsalResult);
  await activate('#read35-next','document.querySelector("#read35-prompt").textContent.includes("問2")');

  await nav();
  await activate('#reading29-menu > summary','document.querySelector("#reading29-menu").open');
  await activate('#find37-entry > summary','document.querySelector("#find37-entry").open');
  await activate('[data-find37="notice"]','document.body.classList.contains("find37-active")');
  await choose('#macro-rel','mk_l');
  const search=await capture();
  const restoredSearch=await unpack(search);
  assert.deepEqual(restoredSearch.current.search,search.current.search);
  assert.equal(restoredSearch.current.selection,'mk_l');
  await activate('#find37-missing','!document.querySelector("#find37-result").hidden');
  const results=await capture();
  const findings=await unpack(results);
  assert.deepEqual(findings.current.findings,results.current.findings);
  assert(await evaluate('document.querySelector("#find37-records").textContent.includes("見つけられない")'));

  await nav();
  await activate('#reading29-menu > summary','document.querySelector("#reading29-menu").open');
  await activate('#trial37-start','document.body.classList.contains("trial37-active")');
  await activate('[data-experience37="skip"]','!document.querySelector("#task37").hidden');
  await activate('#conditions37 [data-condition37="1"]', `document.querySelector('#conditions37 [data-condition37="1"]').getAttribute('aria-pressed')==='true'`);
  await activate('#evidence-unknown37','document.querySelector("#evidence-unknown37").getAttribute("aria-pressed")==="true"');
  const practice=await capture(),reopened=await unpack(practice);
  assert.deepEqual(reopened.practice,practice.practice);
  assert(await evaluate(`(() => {
    const api=window.__3dslReadingState,before=api.capture(),bad=structuredClone(before);
    delete bad.practice.first.draft.view.fit[0];
    try{api.restore(bad);return false;}catch{return JSON.stringify(api.capture())===JSON.stringify(before);}
  })()`), 'a sparse practice vector is rejected without changing the draft');
  assert(await evaluate('document.body.classList.contains("trial37-active") && document.querySelector("#evidence-unknown37").getAttribute("aria-pressed")==="true"'));
  await activate('#exit37','!document.body.classList.contains("trial37-active")');
  assert(await evaluate('document.querySelector("#trial37-start").textContent==="読図を続ける"'));
}
