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

// Descendants of the sandboxed guide can run in different renderer processes.
// Bind each test context to its owner's iframe without relaxing the sandbox.
async function withCompanyFrames(page, run) {
  const sessions = new Map();
  const root = {};
  const evaluate = async (owner, expression, userGesture = false) => {
    const params = {expression, awaitPromise: true, returnByValue: true, userGesture};
    if (owner.contextId) params.contextId = owner.contextId;
    const value = await page.cmd('Runtime.evaluate', params, owner.sessionId);
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
    return value.result.value;
  };
  async function frame(owner, selector, ready) {
    return waitFor(async () => {
      let frameId;
      try {
        const {result} = await page.cmd('Runtime.evaluate', {
          expression: 'document.querySelector(' + JSON.stringify(selector) + ')',
          ...(owner.contextId ? {contextId: owner.contextId} : {}),
          objectGroup: 'company-reading-state-test',
        }, owner.sessionId);
        if (!result?.objectId) return null;
        const {node} = await page.cmd('DOM.describeNode', {objectId: result.objectId}, owner.sessionId);
        await page.cmd('Runtime.releaseObject', {objectId: result.objectId}, owner.sessionId);
        frameId = node.frameId;
        if (!frameId) return null;
        let sessionId = sessions.get(frameId) ?? owner.sessionId;
        if (!sessions.has(frameId)) {
          const {targetInfos} = await page.cmd('Target.getTargets');
          if (targetInfos.some(target => target.type === 'iframe' && target.targetId === frameId)) {
            ({sessionId} = await page.cmd('Target.attachToTarget', {targetId: frameId, flatten: true}));
            sessions.set(frameId, sessionId);
          }
        }
        const {executionContextId: contextId} = await page.cmd('Page.createIsolatedWorld', {
          frameId, worldName: 'company-reading-state-test',
        }, sessionId);
        const context = {sessionId, contextId};
        return await evaluate(context, ready) ? context : null;
      } catch (error) {
        if (/navigated or closed|session.*not found|no session|target closed/i.test(error.message)) {
          const sessionId = sessions.get(frameId);
          if (sessionId) {
            sessions.delete(frameId);
            try { await page.cmd('Target.detachFromTarget', {sessionId}); } catch {}
          }
          return null;
        }
        if (/frame with (?:given|the given) id|no (?:frame|target|node) (?:for|with) given id|cannot find (?:default execution )?context|execution context was destroyed/i.test(error.message)) return null;
        throw error;
      }
    }, 'company reader frame ' + selector);
  }
  async function enter(owner, selector) {
    assert(await evaluate(owner, `(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      if (!button?.getClientRects().length) return false;
      button.scrollIntoView({block:'center'});button.focus();
      return document.activeElement === button;
    })()`, true), 'focus ' + selector);
    await page.cmd('Input.dispatchKeyEvent', {type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, text:'\r'});
    await page.cmd('Input.dispatchKeyEvent', {type:'keyUp', key:'Enter', code:'Enter', windowsVirtualKeyCode:13});
  }
  async function choose(owner, selector, value) {
    assert(await evaluate(owner, `(() => {
      const select = document.querySelector(${JSON.stringify(selector)});
      select.value = ${JSON.stringify(value)};
      if (select.value !== ${JSON.stringify(value)}) return false;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    })()`), selector + ' admits ' + value);
  }
  try {
    await run({root, evaluate, frame, enter, choose});
  } finally {
    for (const sessionId of sessions.values()) {
      try { await page.cmd('Target.detachFromTarget', {sessionId}); } catch {}
    }
  }
}

async function checkHostedDetailBookmark({page, width, go, click, settle}) {
  const path = '/library/' + companyReadingStateCase.id + '/';
  const key = '3dsl:reading-state:1:' + companyReadingStateCase.id;
  const detailFrame = '#frame-slot iframe';
  const localFrame = '#local-frame iframe';
  const detailReady = 'document.querySelector("#pathway")?.options.length > 1';
  const localReady = 'document.querySelector("#example33 table") !== null';
  const detailView = `(() => {
    const byId = id => document.getElementById(id);
    return {path:byId('pathway').value, selection:byId('targets33').value,
      statute:byId('statute').value, coverage:byId('coverage-unit').value,
      query:byId('article-query').value, article:byId('article-results').value,
      articleOpen:byId('article-original').open, articleTitle:byId('article-title').textContent,
      local:!byId('local-panel').hidden};
  })()`;
  const localView = `(() => {
    const route = document.querySelector('nav button[aria-pressed="true"]')?.dataset.route;
    return {route, statute:document.querySelector('#statute').value,
      open:document.querySelector('main > details').open,
      heading:document.querySelector('#heading').textContent};
  })()`;
  await withCompanyFrames(page, async ({root, evaluate, frame, enter, choose}) => {
    const guide = () => frame(root, '[data-guided-stage] iframe', 'document.querySelector("#plot polyline") !== null');
    const status = text => waitFor(
      () => page.evaluate(`document.querySelector('#reading-state-status').textContent.includes(${JSON.stringify(text)})`),
      'company work page reports ' + text,
    );
    await go(page, path);
    await page.evaluate(`localStorage.removeItem(${JSON.stringify(key)})`);
    await page.evaluate('document.querySelector("[data-guided-stage] iframe").scrollIntoView({block:"center",behavior:"instant"})');
    const reader = await guide();
    await enter(reader, '#detail');
    const detail = await frame(reader, detailFrame, detailReady);
    await choose(detail, '#statute', 'succession');
    await choose(detail, '#pathway', 'reorganization');
    const selection = await evaluate(detail, 'document.querySelector("#targets33").options[2].value');
    await choose(detail, '#targets33', selection);
    await choose(detail, '#coverage-unit', '5/3');
    await enter(detail, '#article-search > summary');
    assert(await evaluate(detail, `(() => {
      const input = document.querySelector('#article-query');input.value = '759';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      return [...document.querySelector('#article-results').options].some(option => option.value === '759');
    })()`));
    await choose(detail, '#article-results', '759');
    if (!await evaluate(detail, 'document.querySelector("#article-original").open')) await enter(detail, '#article-original > summary');
    await enter(detail, '#open-local');
    const local = await frame(detail, localFrame, localReady);
    await choose(local, '#chapter', 'merger');
    await choose(local, '#statute', 'before_debt/after_debt');
    await enter(local, 'main > details > summary');
    const expectedDetail = await evaluate(detail, detailView);
    const expectedLocal = await evaluate(local, localView);
    assert.deepEqual(expectedDetail, {
      path:'reorganization', selection, statute:'succession', coverage:'5/3',
      query:'759', article:'759', articleOpen:true, articleTitle:expectedDetail.articleTitle, local:true,
    });
    assert.match(expectedDetail.articleTitle, /^759条/);
    assert.deepEqual(expectedLocal, {route:'merger', statute:'before_debt/after_debt', open:true, heading:expectedLocal.heading});

    await waitFor(() => page.evaluate('!document.querySelector("#reading-state-save").disabled'), 'company save ready');
    await click(page, '#reading-state-save');
    await status('保存しました');
    const saved = await page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);
    assert.equal(saved.reader.schema, 2, 'the published save control stores a nested detail bookmark');
    assert.equal(await page.evaluate('document.activeElement.id'), 'reading-state-save');
    if (width === 360) {
      // Exercise the same detail bookmark under the last published 1.38.0 revision.
      saved.revision = '679615fd310e198ba400817e69795d02258e1344951d8619679f3672e4eeb2a4';
      await page.evaluate(`localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(saved))})`);
    }

    await go(page, path);
    const reopenedReader = await guide();
    assert(await evaluate(reopenedReader, 'document.querySelector("#detailed").hidden'));
    await waitFor(() => page.evaluate('!document.querySelector("#reading-state-resume").disabled'), 'company resume ready');
    await click(page, '#reading-state-resume');
    await status('戻りました');
    await settle();
    const reopenedDetail = await frame(reopenedReader, detailFrame, detailReady);
    const reopenedLocal = await frame(reopenedDetail, localFrame, localReady);
    assert.deepEqual(await evaluate(reopenedDetail, detailView), expectedDetail);
    assert.deepEqual(await evaluate(reopenedLocal, localView), expectedLocal);
    assert.equal(await page.evaluate('document.activeElement.id'), saved.page.anchor, 'reopening detail keeps the work-page focus');
    await enter(reopenedDetail, '#law-structure33');
    const returned = 'document.querySelector("#detailed").hidden && document.querySelector("#route").value === "focus_life_merger"';
    await waitFor(() => evaluate(reopenedReader, returned), 'the restored detail returns to its matching main diagram');

    // A bookmark written by the prior reader can still restore the main view.
    await click(page, '#reading-state-save');
    await status('保存しました');
    const legacyBookmark = await page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);
    assert.equal(legacyBookmark.reader.schema, 1);
    legacyBookmark.revision = '8c0a9cd765255ee7e313216a8c2fac7a2c5352bdcc1ea302ed1f10a8a4f8f4a2';
    await page.evaluate(`localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(legacyBookmark))})`);
    await go(page, path);
    const legacyReader = await guide();
    await waitFor(() => page.evaluate('!document.querySelector("#reading-state-resume").disabled'), 'prior company bookmark is available');
    await click(page, '#reading-state-resume');
    await status('戻りました');
    assert(await evaluate(legacyReader, returned), 'a prior-release bookmark restores its main view');
    await click(page, '#reading-state-forget');
    await status('削除しました');
  });
}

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
  for (const [route,key,article] of [
    ['merger','b_stays','750'], ['division','b_stays','759'], ['comparison','b_stays','750'],
    ['division','s_transfer','759'], ['focus_life_split','v24_Bstays','759'],
    ['focus_life_split','v24_B0','759'], ['focus_cmp_split','ov_B1','759'],
  ]) {
    const source=await evaluate(`(() => {
      structureDiagnostics.setRoute(${JSON.stringify(route)});
      structureDiagnostics.setSelection(${JSON.stringify(key)});
      return {hash:document.querySelector('#source-buttons a').hash,detail:document.querySelector('#detail').textContent,
        articles:[...document.querySelectorAll('#source-buttons button')].map(b=>b.textContent).filter(label=>/^第[0-9]+条$/.test(label))};
    })()`);
    assert.equal(source.hash,'#Mp-At_'+article,route+' / '+key);
    assert.equal(source.detail,'第'+article+'条を開く');
    assert.deepEqual(source.articles.slice(0,2),article==='759'?['第759条','第758条']:['第750条']);
    if(article==='759')assert(!source.articles.includes('第750条'));
  }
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
  const detailBookmark=await capture();
  assert.equal(detailBookmark.schema,2);
  assert(detailBookmark.detail);
  const reopenedDetail=await unpack(detailBookmark);
  assert.deepEqual(reopenedDetail.detail,detailBookmark.detail);
  await assert.rejects(() => apply({...detailBookmark,detail:{...detailBookmark.detail,article:'unknown'}}));
  assert.deepEqual((await capture()).detail,detailBookmark.detail,'rejected detail restore preserves the current detail view');
  assert.equal(await apply(opened),true,'a main-only bookmark can close an open detail view');
  assert(await evaluate('document.querySelector("#detailed").hidden'));
  assert.deepEqual(await evaluate(companyReadingStateCase.view),view);
  await activate('#detail','!document.querySelector("#detailed").hidden');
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
  assert.match(await evaluate('document.getElementById(document.querySelector("#find37-note").getAttribute("aria-describedby")).textContent'),/今の読解状態を保存.*このブラウザー.*保存を削除/);
  await evaluate('document.querySelector("#find37-note").value="催告と異議の向きを確認"');
  const results=await capture();
  const findings=await unpack(results);
  assert.deepEqual(findings.current.findings,results.current.findings);
  assert.equal(findings.current.memo,'催告と異議の向きを確認');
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
  await checkHostedDetailBookmark({page,width,go,click,settle});
}
