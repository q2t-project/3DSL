import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { waitFor } from './site-browser.mjs';
import { checkAcademicReadingState, academicReadingStateCase } from './reading-state-academic.mjs';
import { checkTimeReadingState, timeReadingStateCase } from './reading-state-time.mjs';
import { checkCompanyReadingState, companyReadingStateCase } from './reading-state-company.mjs';

const additionalCases = [academicReadingStateCase, timeReadingStateCase, companyReadingStateCase];

// Exercise the published controls and rendered landmarks. Adapter inspection
// supplies the saved-state oracle; it does not replace the user's route.
export async function checkReadingState({ page, width, go, click }) {
  const settle = () => page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  const capture = () => page.evaluate('window.__3dslReadingState?.capture() ?? null');
  const apply = value => page.evaluate(`window.__3dslReadingState.restore(${JSON.stringify(value)})`);
  async function choose(selector, value, evaluate = expression => page.evaluate(expression)) {
    assert(await evaluate(`(() => {const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};
      if(el.value!==${JSON.stringify(value)})return false;el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`));
    await settle();
  }
  async function key(selector, value, evaluate = expression => page.evaluate(expression)) {
    const focus=await evaluate(`(() => {
      const el=document.querySelector(${JSON.stringify(selector)});
      el?.focus({preventScroll:true});
      const rect=el?.getBoundingClientRect(),style=el?getComputedStyle(el):null;
      return {focused:!!el&&document.activeElement===el,documentFocused:document.hasFocus(),
        activeElement:{tag:document.activeElement?.tagName??null,id:document.activeElement?.id??null},
        target:{exists:!!el,tag:el?.tagName??null,id:el?.id??null,disabled:el?.disabled??null,
          visible:!!el&&el.getClientRects().length>0&&rect.width>0&&rect.height>0&&style.visibility!=='hidden',
          rect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null},
        userActivation:{active:navigator.userActivation?.isActive,everActive:navigator.userActivation?.hasBeenActive}};
    })()`);
    assert(focus?.focused,'native '+value+' focus '+selector+': '+JSON.stringify(focus));
    const code=value==='ArrowRight'?39:value==='ArrowDown'?40:13;
    await page.cmd('Input.dispatchKeyEvent',{type:'keyDown',key:value,code:value,windowsVirtualKeyCode:code,
      ...(value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});
    await page.cmd('Input.dispatchKeyEvent',{type:'keyUp',key:value,code:value,windowsVirtualKeyCode:code});
    await settle();
  }
  const causeView = `(() => ({selection:selected,route:routeIndex,step:routeIndex<0?0:stepIndex,
    angle:[az,el],center,scale:homeScale*mag,pan:[cx,cy],width:W,height:H,
    point:project(byId.get('out').xyz).slice(0,2),title:document.querySelector('#pTitle').textContent}))()`;
  const chemicalView = `(() => ({selection:state.sel,topic:state.topic,read:state.read,comparison:separation.group,
    frame:state.frame,conditions:[state.filtrate,state.filterCapacity,state.absLimit,state.regenLimit],
    angle:[state.theta,state.elev],center:state.center,scale:S,pan:state.pan,
    width:cv.parentElement.clientWidth,height:H,
    point:project(T['whole/abs'].xyz).map((v,i)=>i===0?v-cv.parentElement.scrollLeft:v),
    title:document.querySelector('#topicTitle').textContent}))()`;
  function near(actual, expected, label) {
    assert(Math.abs(actual-expected)<1e-7*Math.max(1,Math.abs(expected)), `${label}: ${actual} / ${expected}`);
  }
  function sameView(actual, expected, label) {
    for(const field of ['selection','route','step','topic','read','comparison','frame','conditions','angle','center','title']) {
      if(field in expected)assert.deepEqual(actual[field],expected[field],label+': '+field);
    }
    const ratio=Math.min(actual.width/expected.width,actual.height/expected.height);
    near(actual.scale,expected.scale*ratio,label+': camera scale');
    for(let i=0;i<2;i++)near(actual.point[i]-[actual.width,actual.height][i]/2,
      (expected.point[i]-[expected.width,expected.height][i]/2)*ratio,label+': projected common point '+i);
  }
  async function navigate(id) {
    await go(page,`/library/${id}/read/`);
    await waitFor(capture,'reading-state adapter '+id);await settle();
  }
  async function roundtrip(id, saved, view, expected) {
    await navigate(id);assert.equal(await apply(saved),true);await settle();
    sameView(await page.evaluate(view),expected,id+' same viewport');
    const other=width===360?1280:360;
    await page.cmd('Emulation.setDeviceMetricsOverride',{width:other,height:800,deviceScaleFactor:1,mobile:other===360});
    await navigate(id);assert.equal(await apply(saved),true);await settle();
    sameView(await page.evaluate(view),expected,id+' other viewport');
    await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width===360});
    await navigate(id);assert.equal(await apply(saved),true);await settle();
    sameView(await page.evaluate(view),expected,id+' original viewport again');
  }
  async function rejects(changes) {
    for(const change of changes) {
      const result=await page.evaluate(`(() => {const api=window.__3dslReadingState,before=api.capture(),bad=structuredClone(before);
        ${change}
        let rejected=false;try{api.restore(bad);}catch{rejected=true;}
        return {rejected,unchanged:JSON.stringify(api.capture())===JSON.stringify(before)};})()`);
      assert.deepEqual(result,{rejected:true,unchanged:true},'invalid bookmark is rejected atomically: '+change);
    }
  }

  await navigate('26111901');
  await click(page,'#entry button:first-child');await click(page,'#nextStep');
  await choose('#list','common');await key('canvas','ArrowRight');await click(page,'#plus');
  await page.evaluate('document.querySelector("#panel").scrollTop=40');
  const cause=await capture(),causeExpected=await page.evaluate(causeView);
  await roundtrip('26111901',cause,causeView,causeExpected);
  assert.deepEqual(await capture(),cause,'cause restores the selected route, paragraph position and camera');
  await rejects([
    'bad.route=9999;', 'bad.selection="missing-point";', 'bad.camera.mag=null;',
    'bad.camera.center[0]=Infinity;', 'bad.panel.open="true";',
    'bad.extra="unrecognized";', 'Object.setPrototypeOf(bad,{inherited:true});',
  ]);
  // A clear selection with the mobile explanation panel open is also a state.
  await click(page,'#clear-selection');
  if(width===360)await click(page,'#mobileinfo');
  const clearCause=await capture();await click(page,'#home');assert.equal(await apply(clearCause),true);
  assert.deepEqual(await capture(),clearCause);

  await navigate('26112101');
  await click(page,'#operationEntries [data-key="system/sep"]');await click(page,'#openGroupComparison');
  await click(page,'#compareDistillation');await click(page,'#compareAbsorption');
  await key('#plot','ArrowRight');await click(page,'#plus');
  await page.evaluate('document.querySelector("#atlasSources").open=true;document.querySelector("#selected").scrollIntoView({block:"start"})');
  const chemical=await capture(),chemicalExpected=await page.evaluate(chemicalView);
  await roundtrip('26112101',chemical,chemicalView,chemicalExpected);
  assert.deepEqual(await capture(),chemical,'chemical restores history, open explanations and reader position');
  await rejects([
    'bad.current.topic="missing-topic";', 'bad.current.sel="missing-point";',
    'bad.current.factor=NaN;', 'bad.current.viewport.width=0;', 'bad.current.read="missing-reading";',
    'bad.current.frame=6;', 'bad.current.absLimit=0;', 'bad.history[0].sel="missing-point";',
    'bad.current.__proto__={polluted:true};', 'bad.current.arbitrary="not-state";',
  ]);
  const previous=chemical.history.at(-1);
  await click(page,'#back');await settle();
  const wentBack=await capture();
  assert.deepEqual(wentBack.current,previous,'previous display restores its own camera, conditions and text position');
  assert.equal(wentBack.history.length,chemical.history.length-1);

  // Every published topic must create a restorable state. This catches state
  // enums and per-topic requirements that a two-operation example cannot cover.
  const topics=await page.evaluate('[...document.querySelector("#topic").options].map(option=>option.value)');
  for(const value of topics) {
    await choose('#topic',value);
    const saved=await capture(),before=await page.evaluate(chemicalView);
    await click(page,'#reset');assert.equal(await apply(saved),true);await settle();
    sameView(await page.evaluate(chemicalView),before,'chemical topic '+value);
  }
  await choose('#topic','pressure');await choose('#pressure','1');await choose('#rate','1');
  const pressure=await capture();await click(page,'#reset');assert.equal(await apply(pressure),true);
  assert.equal((await capture()).current.frame,4);
  await choose('#topic','all');
  await click(page,'#fieldEntry');await click(page,'#selected [data-field="7"]');
  await key('#plot','ArrowRight');await click(page,'#plus');
  const field=await capture(),fieldExpected=await page.evaluate(chemicalView);
  await roundtrip('26112101',field,chemicalView,fieldExpected);

  for(const check of [checkAcademicReadingState,checkTimeReadingState,checkCompanyReadingState]) {
    await check({page,width,go,click,choose,key,settle});
  }

  // Opaque-origin frames can use a separate DevTools target. Inspection here
  // leaves their real sandbox and the deployed parent/child protocol intact.
  const contexts=new Map(),sessions=new Map(),frameBindings=new Map();
  const runtimeErrors=[];
  const safeError=value=>String(value??'').replace(/[a-f0-9]{64}/gi,'[redacted]').slice(0,700);
  page.events.addEventListener('Runtime.exceptionThrown',({detail,sessionId})=>{
    const error=detail.exceptionDetails;
    runtimeErrors.push({context:error.executionContextId,sessionId:sessionId??null,text:safeError(error.exception?.description||error.text),
      line:error.lineNumber,column:error.columnNumber});
    if(runtimeErrors.length>8)runtimeErrors.shift();
  });
  function clearContexts(sessionId) {
    for(const [key,context] of contexts)if(context.sessionId===sessionId)contexts.delete(key);
  }
  page.events.addEventListener('Runtime.executionContextCreated',({detail,sessionId})=>{
    const context={...detail.context,sessionId:sessionId??null};
    contexts.set(context.uniqueId??(context.sessionId??'root')+':'+context.id,context);
  });
  page.events.addEventListener('Runtime.executionContextDestroyed',({detail,sessionId})=>{
    for(const [key,context] of contexts)if(context.sessionId===(sessionId??null) &&
      (detail.executionContextUniqueId?context.uniqueId===detail.executionContextUniqueId:context.id===detail.executionContextId))contexts.delete(key);
  });
  page.events.addEventListener('Runtime.executionContextsCleared',({sessionId})=>clearContexts(sessionId??null));
  page.events.addEventListener('Target.detachedFromTarget',({detail})=>{
    clearContexts(detail.sessionId);
    for(const [id,session] of sessions)if(session.sessionId===detail.sessionId)sessions.delete(id);
  });
  await page.cmd('Runtime.enable');
  async function dropFrameSession(id) {
    const cached=sessions.get(id);
    if(!cached)return;
    sessions.delete(id);
    clearContexts(cached.sessionId);
    try{await page.cmd('Target.detachFromTarget',{sessionId:cached.sessionId});}catch{}
  }
  async function inFrame(id,expression,{requireAdapter=true,userGesture=false}={}) {
    // A prior page and its child can remain alive in BFCache. Start from the
    // actual DOM iframe's Frame ID, then use a session-scoped unique context.
    // The URL/token remain an additional guard and never enter diagnostics.
    const binding={ownerFrameId:null,frameId:null,loaderId:null,targetId:null,sessionId:null,contextUniqueId:null};
    frameBindings.set(id,binding);
    let frameId;
    try{
      const {root}=await page.cmd('DOM.getDocument',{depth:0});
      const {nodeId}=await page.cmd('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-guided-stage] iframe'});
      if(!nodeId){await dropFrameSession(id);return null;}
      const {node}=await page.cmd('DOM.describeNode',{nodeId});
      frameId=node.frameId;
    }catch(error){
      if(/Could not find node with given id|No node with given id/.test(error.message)){await dropFrameSession(id);return null;}
      throw error;
    }
    binding.ownerFrameId=frameId??null;
    if(!frameId){await dropFrameSession(id);return null;}
    const parentValue=await page.cmd('Runtime.evaluate',{awaitPromise:true,returnByValue:true,userGesture:false,expression:`(() => {
      const frame=document.querySelector('[data-guided-stage] iframe');
      if(!frame)return null;
      const url=new URL(frame.src,location.href),token=new URLSearchParams(url.hash.slice(1)).get('reading-session');
      if(url.origin!==location.origin || url.pathname!==${JSON.stringify('/library/'+id+'/read/')} || !/^[a-f0-9]{64}$/.test(token??''))return null;
      return {url:url.href,token};
    })()`});
    if(parentValue.exceptionDetails)throw new Error(safeError(parentValue.exceptionDetails.exception?.description||parentValue.exceptionDetails.text));
    const expected=parentValue.result.value;
    if(!expected){await dropFrameSession(id);return null;}
    if(sessions.get(id)?.url!==expected.url || sessions.get(id)?.frameId!==frameId)await dropFrameSession(id);
    const identity=`location.href===${JSON.stringify(expected.url)} &&
      new URLSearchParams(location.hash.slice(1)).get('reading-session')===${JSON.stringify(expected.token)}
      ${requireAdapter?'&& !!window.__3dslReadingState':''}`;
    const source=`(async()=>{if(!(${identity}))return null;return {current:true,value:await (${expression})};})()`;
    const gone=error=>/Cannot find context|Execution context was destroyed|Cannot find default execution context|Session.*not found|No session|Target closed|Inspected target navigated or closed/.test(error.message);
    function currentContext(sessionId) {
      const matches=[...contexts.values()].filter(context=>context.sessionId===sessionId && context.auxData?.isDefault &&
        context.auxData.frameId===frameId && typeof context.uniqueId==='string');
      binding.contextCount=matches.length;
      return matches.at(-1);
    }
    async function evaluate(context) {
      const session=context.sessionId??undefined,options={uniqueContextId:context.uniqueId};
      binding.sessionId=context.sessionId;binding.contextUniqueId=context.uniqueId;binding.contextFrameId=context.auxData.frameId;
      try {
        if(userGesture){
          const probe=await page.cmd('Runtime.evaluate',{expression:identity,returnByValue:true,userGesture:false,...options},session);
          if(probe.exceptionDetails)throw new Error(safeError(probe.exceptionDetails.exception?.description||probe.exceptionDetails.text));
          if(probe.result.value!==true)return null;
        }
        const value=await page.cmd('Runtime.evaluate',{expression:source,awaitPromise:true,returnByValue:true,userGesture,...options},session);
        if(value.exceptionDetails)throw new Error(safeError(value.exceptionDetails.exception?.description||value.exceptionDetails.text));
        return value.result.value?.current===true?value.result.value:null;
      } catch(error) {
        if(gone(error)){contexts.delete(context.uniqueId);return null;}
        throw new Error(safeError(error.message));
      }
    }
    function findFrame(tree) {
      if(tree.frame.id===frameId)return tree.frame;
      for(const child of tree.childFrames??[]){const found=findFrame(child);if(found)return found;}
      return null;
    }
    async function verifySession(cached) {
      binding.targetId=cached.targetId;binding.sessionId=cached.sessionId;
      try{
        const {frameTree}=await page.cmd('Page.getFrameTree',{},cached.sessionId);
        binding.frameId=frameTree.frame.id;binding.loaderId=frameTree.frame.loaderId??null;
        cached.loaderId=binding.loaderId;
        return frameTree.frame.id===frameId;
      }catch(error){if(gone(error))return false;throw error;}
    }
    const cached=sessions.get(id);
    if(cached){
      if(await verifySession(cached)){
        const context=currentContext(cached.sessionId);
        if(!context)return null;
        const value=await evaluate(context);
        if(value!==null)return value.value??null;
      }
      await dropFrameSession(id);
    }
    const localContext=currentContext(null);
    if(localContext){
      const {frameTree}=await page.cmd('Page.getFrameTree'),frame=findFrame(frameTree);
      if(frame){
        binding.targetId=null;binding.frameId=frame.id;binding.loaderId=frame.loaderId??null;
        const value=await evaluate(localContext);if(value!==null)return value.value??null;
      }
    }
    const {targetInfos}=await page.cmd('Target.getTargets');
    const urlTargets=targetInfos.filter(target=>{
      if(target.type!=='iframe')return false;
      try{
        const url=new URL(target.url);
        return url.href===expected.url && new URLSearchParams(url.hash.slice(1)).get('reading-session')===expected.token;
      }catch{return false;}
    });
    binding.urlTargetIds=urlTargets.slice(0,4).map(target=>target.targetId);
    const targets=urlTargets.filter(target=>target.targetId===frameId);
    if(!targets.length)return null;
    assert.equal(targets.length,1,'one current reader target for '+id);
    const {sessionId}=await page.cmd('Target.attachToTarget',{targetId:targets[0].targetId,flatten:true});
    const attached={sessionId,url:expected.url,frameId,targetId:targets[0].targetId,loaderId:null};
    sessions.set(id,attached);
    if(!await verifySession(attached)){await dropFrameSession(id);return null;}
    await page.cmd('Runtime.enable',{},sessionId);
    const context=currentContext(sessionId);
    if(!context)return null;
    const value=await evaluate(context);
    if(value===null){await dropFrameSession(id);return null;}
    return value.value??null;
  }
  async function readerLayout(id) {
    const additional=additionalCases.find(work=>work.id===id);
    if(additional)return inFrame(id,additional.layout);
    const cause=id==='26111901';
    const camera=cause
      ? `[az,el,mag,homeScale,scale,cx,cy].every(Number.isFinite) && mag>0 && homeScale>0 && scale>0 &&
        vector(center,3) && [camR,camU,camF].every(value=>vector(value,3))`
      : `[state.theta,state.elev,state.factor,S].every(Number.isFinite) && state.factor>0 && S>0 &&
        vector(state.center,3) && vector(state.pan,2)`;
    return inFrame(id,`(() => {
      const vector=(value,length)=>Array.isArray(value)&&value.length===length&&value.every(Number.isFinite);
      const surface=${cause?'canvas':'cv'},rect=surface.getBoundingClientRect();
      const documentCanvas=document.querySelector(${JSON.stringify(cause?'#scene canvas':'#plot')});
      const box=element=>{const value=element.getBoundingClientRect();return {x:value.x,y:value.y,width:value.width,height:value.height};};
      const ancestors=[];
      for(let element=surface;element&&ancestors.length<8;element=element.parentElement){
        const style=getComputedStyle(element);
        ancestors.push({tag:element.tagName,id:element.id,hidden:element.hidden,inert:element.inert,
          display:style.display,visibility:style.visibility,contentVisibility:style.contentVisibility,
          computedWidth:style.width,computedHeight:style.height,clientRects:element.getClientRects().length,rect:box(element)});
      }
      const dimensions=[W,H,rect.width,rect.height,surface.width,surface.height].every(value=>Number.isFinite(value)&&value>0)
        && Math.abs(W-rect.width)<1 && Math.abs(H-rect.height)<1;
      const cameraValid=${camera};
      const landmark=${cause?"byId.get('out')?.xyz":"T['whole/abs']?.xyz"};
      const point=cameraValid&&vector(landmark,3)?project(landmark):null;
      const projectionFinite=Array.isArray(point)&&point.length>=2&&point.every(Number.isFinite);
      return {ready:dimensions&&cameraValid&&projectionFinite,width:W,height:H,
        canvas:{width:rect.width,height:rect.height,backingWidth:surface.width,backingHeight:surface.height,
          sameAsDocumentCanvas:surface===documentCanvas,ownerDocumentMatches:surface.ownerDocument===document,
          connected:surface.isConnected,documentCanvas:documentCanvas?box(documentCanvas):null,ancestors},
        cameraValid,projectionFinite};
    })()`);
  }
  async function parentReady(id) {
    runtimeErrors.length=0;
    frameBindings.delete(id);
    let renderer=null;
    // Passive, bounded handshake metadata only: never retain bookmark state
    // or the authentication token, and never intercept a transferred port.
    const probe=await page.cmd('Page.addScriptToEvaluateOnNewDocument',{source:`(() => {
      const trace=window.__readingHandshakeTrace=[];
      addEventListener('message',event=>{
        const data=event.data;
        if(data?.channel!=='3dsl-reading-state'||data.protocol!==1||data.action!=='hello')return;
        trace.push({at:Math.round(performance.now()),origin:event.origin,sourceParent:event.source===parent,
          sourceReader:event.source===document.querySelector('[data-guided-stage] iframe')?.contentWindow,
          requestId:typeof data.requestId==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(data.requestId)?data.requestId:null,
          workId:typeof data.workId==='string'&&/^[0-9]{8}$/.test(data.workId)?data.workId:null,
          ok:typeof data.ok==='boolean'?data.ok:null,ports:event.ports.length,
          revision:typeof data.revision==='string'&&/^[a-f0-9]{64}$/.test(data.revision)?data.revision:null,
          tokenPresent:typeof data.token==='string',tokenLength:typeof data.token==='string'?data.token.length:0,
          hasState:Object.hasOwn(data,'state'),readyState:document.readyState});
        if(trace.length>12)trace.shift();
      },true);
    })();`});
    try{
      await go(page,'/library/'+id+'/');
      await page.evaluate('document.querySelector("[data-guided-stage] iframe").scrollIntoView({block:"center",behavior:"instant"});true');
      await waitFor(()=>page.evaluate('!document.querySelector("#reading-state-save").disabled'),'parent bookmark ready');
      await waitFor(()=>inFrame(id,'true'),'sandboxed reader ready');
      // Navigation can restore scrolling after the first scrollIntoView. Keep
      // the actual reader in view while waiting for its normal layout/render.
      await page.evaluate('document.querySelector("[data-guided-stage] iframe").scrollIntoView({block:"center",behavior:"instant"});true');
      await waitFor(async()=>{
        const visible=await page.evaluate(`(() => {
          const frame=document.querySelector('[data-guided-stage] iframe'),rect=frame.getBoundingClientRect();
          const inside=frame.isConnected&&rect.width>0&&rect.height>0&&rect.left>=-1&&rect.top>=-1&&
            rect.right<=innerWidth+1&&rect.bottom<=innerHeight+1;
          if(!inside)frame.scrollIntoView({block:'center',behavior:'instant'});
          return inside;
        })()`);
        if(!visible)return false;
        renderer=await readerLayout(id);return renderer?.ready;
      },'sandboxed reader has a visible rendered camera '+id+' at '+width+'px');
    }catch(error){
      const binding=frameBindings.get(id)??null;
      const parentInfo=await page.evaluate(`(() => {
        const frame=document.querySelector('[data-guided-stage] iframe');
        const url=frame?new URL(frame.src,location.href):null;
        const token=url?new URLSearchParams(url.hash.slice(1)).get('reading-session'):null;
        const box=element=>{const rect=element.getBoundingClientRect();return {x:rect.x,y:rect.y,width:rect.width,height:rect.height};};
        const ancestors=[];
        for(let element=frame;element&&ancestors.length<8;element=element.parentElement){
          const style=getComputedStyle(element);
          ancestors.push({tag:element.tagName,id:element.id,hidden:element.hidden,inert:element.inert,
            display:style.display,visibility:style.visibility,contentVisibility:style.contentVisibility,
            open:element.tagName==='DETAILS'?element.open:undefined});
        }
        return {path:location.pathname,readyState:document.readyState,
          viewport:{width:innerWidth,height:innerHeight,x:scrollX,y:scrollY,visibility:document.visibilityState},
          status:document.getElementById('reading-state-status')?.textContent,
          controlsHidden:document.getElementById('reading-state-controls')?.hidden,
          saveDisabled:document.getElementById('reading-state-save')?.disabled,
          resumeDisabled:document.getElementById('reading-state-resume')?.disabled,
          frame:frame?{connected:frame.isConnected,src:url.origin+url.pathname+url.search,
            tokenPresent:token!==null,tokenLength:token?.length??0,sandbox:frame.getAttribute('sandbox'),
            windowPresent:!!frame.contentWindow,rect:box(frame),ancestors}:null,hello:window.__readingHandshakeTrace??[]};
      })()`).catch(failure=>({diagnosticError:safeError(failure.message)}));
      const childInfo=await inFrame(id,`(() => {
        const bridge=[...document.scripts].map(script=>script.textContent).find(text=>text.includes('channel="3dsl-reading-state"'));
        const token=new URLSearchParams(location.hash.slice(1)).get('reading-session');
        return {path:location.pathname,origin:location.origin,windowOrigin:window.origin,readyState:document.readyState,
          viewport:{width:innerWidth,height:innerHeight,visibility:document.visibilityState,focused:document.hasFocus()},
          prerendering:document.prerendering??null,
          body:{clientWidth:document.body?.clientWidth??null,clientHeight:document.body?.clientHeight??null},
          html:{clientWidth:document.documentElement.clientWidth,clientHeight:document.documentElement.clientHeight},
          connected:document.documentElement.isConnected,adapter:!!window.__3dslReadingState,
          capture:typeof window.__3dslReadingState?.capture,restore:typeof window.__3dslReadingState?.restore,
          bridge:!!bridge,revision:bridge?.match(/revision="([a-f0-9]{64})"/)?.[1]??null,
          tokenPresent:token!==null,tokenLength:token?.length??0,hello:window.__readingHandshakeTrace??[]};
      })()`,{requireAdapter:false}).catch(failure=>({diagnosticError:safeError(failure.message)}));
      const rendererBeforeScreenshot=await readerLayout(id).catch(failure=>({diagnosticError:safeError(failure.message)}));
      if(!renderer)renderer=rendererBeforeScreenshot;
      let screenshot;
      try{
        const filename='reading-state-'+id+'-'+width+'.png';
        await mkdir(new URL('../../ci-logs/',import.meta.url),{recursive:true});
        const capture=await page.cmd('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
        const bytes=Buffer.from(capture.data,'base64');
        await writeFile(new URL('../../ci-logs/'+filename,import.meta.url),bytes);
        screenshot={file:filename,bytes:bytes.length};
      }catch(failure){screenshot={diagnosticError:safeError(failure.message)};}
      const rendererAfterScreenshot=await readerLayout(id).catch(failure=>({diagnosticError:safeError(failure.message)}));
      const childSession=frameBindings.get(id)?.sessionId;
      const childLayoutMetrics=childSession
        ? await page.cmd('Page.getLayoutMetrics',{},childSession).catch(failure=>({diagnosticError:safeError(failure.message)}))
        : {unavailable:'Reader has no current child target session'};
      const browserVersion=await page.cmd('Browser.getVersion').catch(failure=>({diagnosticError:safeError(failure.message)}));
      console.error('[check:reading-state] PARENT_READY_FAILURE',JSON.stringify({id,width,parent:parentInfo,child:childInfo,
        renderer,rendererBeforeScreenshot,rendererAfterScreenshot,screenshot,childLayoutMetrics,browserVersion,binding,runtimeErrors}));
      // A diagnostic screenshot must not turn the original timeout into a pass.
      throw error;
    }finally{
      await page.cmd('Page.removeScriptToEvaluateOnNewDocument',{identifier:probe.identifier});
    }
  }
  async function frameKey(id,selector,value) {await key(selector,value,expression=>inFrame(id,expression,{userGesture:true}));}
  async function frameClick(id,selector) {await frameKey(id,selector,'Enter');}
  async function status(includes) {
    try {
      await waitFor(()=>page.evaluate(`document.querySelector('#reading-state-status').textContent.includes(${JSON.stringify(includes)})`),'bookmark status '+includes);
    } catch (error) {
      const observed=await page.evaluate(`({path:location.pathname,message:document.querySelector('#reading-state-status')?.textContent})`);
      throw new Error(error.message+' at '+width+'px '+JSON.stringify(observed),{cause:error});
    }
  }
  const parentCases=[
    {id:'26111901',view:causeView,initial:'selected===null'},
    {id:'26112101',view:chemicalView,initial:'state.sel===null'},
    ...additionalCases,
  ];
  for(const {id,view,initial,setup} of parentCases) {
    const storageKey='3dsl:reading-state:1:'+id;
    await parentReady(id);
    const notice=await page.evaluate(`document.querySelector('#reading-state-save').getAttribute('aria-describedby')
      .split(' ').map(id=>document.getElementById(id).innerText).join(' ')`);
    assert.match(notice,/共用端末.*保存を削除/);
    assert.equal(notice.includes('探索メモ'),id==='26120302');
    assert.equal(notice.includes('検索語'),id==='26120301'||id==='26120302');
    await page.evaluate(`localStorage.removeItem(${JSON.stringify(storageKey)})`);
    if(setup) {
      await setup({
        click:selector=>frameClick(id,selector),
        key:(selector,value)=>frameKey(id,selector,value),
        choose:(selector,value)=>choose(selector,value,expression=>inFrame(id,expression)),
        evaluate:expression=>inFrame(id,expression),
        settle:()=>inFrame(id,'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))'),
      });
    } else if(id==='26111901') {
      await frameClick(id,'#entry button:first-child');
      assert.equal(await inFrame(id,'routeIndex'),0,'the native cause entry opens the first route');
      await frameClick(id,'#nextStep');
      await choose('#list','common',expression=>inFrame(id,expression));
      await frameKey(id,'canvas','ArrowRight');
      await frameClick(id,'#plus');
    } else {
      await frameClick(id,'#operationEntries [data-key="system/sep"]');
      await frameClick(id,'#openGroupComparison');
      await frameClick(id,'#compareAbsorption');
      await frameKey(id,'#plot','ArrowRight');
      await frameClick(id,'#plus');
    }
    const expected=await inFrame(id,view);
    await click(page,'#reading-state-save');await status('保存しました');
    assert.equal(await page.evaluate('document.activeElement.id'),'reading-state-save',
      'saving returns keyboard focus to the save control');
    const stored=await page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(storageKey)}))`);
    assert.equal(stored.workId,id);assert.equal(stored.schema,1);assert.match(stored.revision,/^[a-f0-9]{64}$/);
    await parentReady(id);
    assert.equal(await inFrame(id,initial),true,'reload starts the diagram normally until the reader chooses resume');
    // Closing a modal in the opaque child must not steal the parent focus
    // while resume returns the reader to the anchor captured by native save.
    await page.evaluate(`(() => {
      const trace=[],events=['focusin','focusout','pointerdown','keydown','click'];
      const element=value=>({tag:value?.tagName??null,id:value?.id??null});
      const record=event=>{
        trace.push({at:Math.round(performance.now()),type:event.type,trusted:event.isTrusted,
          key:event.type==='keydown'?event.key:null,target:element(event.target),active:element(document.activeElement)});
        if(trace.length>24)trace.shift();
      };
      for(const type of events)document.addEventListener(type,record,true);
      window.__readingResumeTraceStop=()=>{
        for(const type of events)document.removeEventListener(type,record,true);
        return trace;
      };
    })()`);
    await frameClick(id,'#atlas-common-legend');
    assert.equal(await inFrame(id,'document.getElementById("atlas-common-legend-dialog").open'),true,
      'the published common legend is open before resuming');
    await click(page,'#reading-state-resume');await status('戻りました');
    await settle();
    assert.equal(await inFrame(id,'document.getElementById("atlas-common-legend-dialog").open'),false,
      'resuming closes the common legend');
    const returnedPage=await page.evaluate(`(() => {
      const anchor=document.getElementById(${JSON.stringify(stored.page.anchor)});
      const rect=anchor.getBoundingClientRect();
      return {focus:document.activeElement.id,activeTag:document.activeElement.tagName,documentFocused:document.hasFocus(),top:rect.top,
        anchor:{id:anchor.id,tabindex:anchor.getAttribute('tabindex'),tabIndex:anchor.tabIndex,disabled:anchor.disabled??null,
          rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}},trace:window.__readingResumeTraceStop()};
    })()`);
    if(returnedPage.focus!==stored.page.anchor){
      const childFocus=await inFrame(id,`(() => {
        const legend=document.getElementById('atlas-common-legend-dialog'),opener=document.getElementById('atlas-common-legend');
        return {focused:document.hasFocus(),active:{tag:document.activeElement?.tagName,id:document.activeElement?.id},
          legendOpen:legend?.open,legendReturnValue:legend?.returnValue,openerDisabled:opener?.disabled,openerInert:opener?.inert};
      })()`);
      console.error('[check:reading-state] RESUME_FOCUS_FAILURE',JSON.stringify({id,width,savedAnchor:stored.page.anchor,parent:returnedPage,child:childFocus}));
    }
    assert.equal(returnedPage.focus,stored.page.anchor,'resuming with an open legend focuses the saved parent anchor');
    assert(Math.abs(returnedPage.top+stored.page.offset)<=1,
      'resuming with an open legend restores the saved parent position: '+JSON.stringify({returnedPage,saved:stored.page}));
    sameView(await inFrame(id,view),expected,id+' real sandboxed save/reopen/resume');
    assert.equal(await inFrame(id,'document.body.inert'),false,'resuming leaves the reader interactive');
    await frameClick(id,'#atlas-common-legend');
    assert.deepEqual(await inFrame(id,`(() => {
      const legend=document.getElementById('atlas-common-legend-dialog');
      return {open:legend.open,returnValue:legend.returnValue};
    })()`),{open:true,returnValue:''},'reopening the legend clears the restore-only close marker');
    await frameClick(id,'#atlas-common-legend-close');
    await waitFor(()=>inFrame(id,`!document.getElementById('atlas-common-legend-dialog').open &&
      document.activeElement.id==='atlas-common-legend' && document.hasFocus()`),
      'ordinary legend close returns focus to its entry');
    // Browser back may revive a cached document. Its old ports were closed on
    // pagehide, so the published resume control must acquire a fresh channel.
    await go(page,'/library/');await page.evaluate('history.back();true');
    await waitFor(()=>page.evaluate(`location.pathname===${JSON.stringify('/library/'+id+'/')} && document.readyState==='complete'`),'return to work through browser history');
    await waitFor(()=>page.evaluate('!document.querySelector("#reading-state-resume")?.disabled'),'resume reconnects after browser back');
    await waitFor(()=>inFrame(id,'true'),'reader after browser back');
    await click(page,'#reading-state-resume');await status('戻りました');
    sameView(await inFrame(id,view),expected,id+' resume after browser back');
    const restored=await inFrame(id,'window.__3dslReadingState.capture()');
    await click(page,'#reading-state-forget');await status('削除しました');
    assert.equal(await page.evaluate('document.activeElement.id'),'reading-state-save',
      'forgetting moves keyboard focus from the disabled forget control to save');
    assert.equal(await page.evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`),null);
    assert.deepEqual(await inFrame(id,'window.__3dslReadingState.capture()'),restored,'forget leaves the live diagram unchanged');

    await page.evaluate(`(() => {const value=${JSON.stringify(stored)};value.revision='0'.repeat(64);localStorage.setItem(${JSON.stringify(storageKey)},JSON.stringify(value));})()`);
    await parentReady(id);await status('図が更新');
    assert(await page.evaluate('document.querySelector("#reading-state-resume").disabled'));
    // Exercise the child's revision gate through the real authenticated port
    // and native resume control, without creating a second protocol client.
    await page.evaluate(`localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(stored))})`);
    await parentReady(id);
    const revisionLabel=id+' at '+width+'px: stale revision';
    const revisionError='図が更新されたため、この保存状態は使えません。新しい図で読み始めて、保存し直してください。';
    assert(await page.evaluate('!document.getElementById("reading-state-resume").disabled'),
      revisionLabel+' starts with an enabled resume control');
    const beforeRevision=await inFrame(id,'window.__3dslReadingState.capture()');
    assert(beforeRevision,revisionLabel+' starts with a captured reader state');
    try{
      await page.evaluate(`(() => {
        const original=MessagePort.prototype.postMessage,channel='3dsl-reading-state',workId=${JSON.stringify(id)};
        const probe=window.__readingRevisionProbe={faults:0,reply:null};
        let documentPort=null,receive=null;
        window.__readingRevisionProbeCleanup=()=>{
          MessagePort.prototype.postMessage=original;
          if(documentPort&&receive)documentPort.removeEventListener('message',receive);
        };
        MessagePort.prototype.postMessage=function(message,...rest){
          if(message?.channel!==channel || message.protocol!==1 || message.workId!==workId || message.action!=='restore')
            return Reflect.apply(original,this,[message,...rest]);
          // Restore the method before sending: only this one request changes.
          MessagePort.prototype.postMessage=original;probe.faults++;documentPort=this;
          const requestId=message.requestId;
          receive=event=>{
            const data=event.data;
            if(data?.channel===channel && data.protocol===1 && data.workId===workId && data.action==='restore' && data.requestId===requestId)
              probe.reply={ok:data.ok,error:typeof data.error==='string'?data.error:null};
          };
          documentPort.addEventListener('message',receive);
          return Reflect.apply(original,this,[{...message,revision:'0'.repeat(64)},...rest]);
        };
      })()`);
      await click(page,'#reading-state-resume');
      assert.equal(await page.evaluate('window.__readingRevisionProbe.faults'),1,
        revisionLabel+' changes exactly one restore request');
      await waitFor(()=>page.evaluate('window.__readingRevisionProbe.reply!==null'),revisionLabel+' receives the child reply');
      const mismatched=await page.evaluate('window.__readingRevisionProbe.reply');
      assert.deepEqual(mismatched,{ok:false,error:revisionError},revisionLabel+' is rejected by the child');
      await waitFor(()=>page.evaluate(`document.getElementById('reading-state-status').textContent===${JSON.stringify(revisionError)} &&
        !document.getElementById('reading-state-resume').disabled`),revisionLabel+' reaches the parent error state');
      assert.equal(await page.evaluate('document.activeElement.id'),'reading-state-resume',
        revisionLabel+' returns keyboard focus to resume');
      assert.deepEqual(await inFrame(id,'window.__3dslReadingState.capture()'),beforeRevision,
        revisionLabel+' leaves the complete reader state unchanged');
    }finally{
      await page.evaluate('window.__readingRevisionProbeCleanup?.();delete window.__readingRevisionProbeCleanup;delete window.__readingRevisionProbe;true');
    }

    // Same-origin sibling frames are not the registered parent. They must not
    // acquire a port, even when they can name the work and handshake protocol.
    await page.evaluate(`new Promise(resolve=>{
      window.__foreignBookmarkReplies=0;addEventListener('message',event=>{if(event.data?.requestId==='foreign_source')window.__foreignBookmarkReplies++;});
      const request={channel:'3dsl-reading-state',protocol:1,workId:${JSON.stringify(id)},requestId:'foreign_source',action:'hello'};
      const other=document.createElement('iframe');other.id='foreign-bookmark-sender';other.onload=()=>resolve(true);
      other.srcdoc='<script>parent.document.querySelector("[data-guided-stage] iframe").contentWindow.postMessage('+JSON.stringify(request)+',"*");<\/script>';document.body.append(other);
    })`);
    await settle();await settle();
    assert.equal(await inFrame(id,initial),true,'foreign frame cannot acquire access to a reader');
    assert.equal(await page.evaluate('window.__foreignBookmarkReplies'),0);
    await page.evaluate('document.querySelector("#foreign-bookmark-sender").remove()');

    await page.evaluate(`(() => {const value=${JSON.stringify(stored)};value.reader={bad:true};localStorage.setItem(${JSON.stringify(storageKey)},JSON.stringify(value));})()`);
    await parentReady(id);await click(page,'#reading-state-resume');await status('読み込めません');
    assert.equal(await page.evaluate('document.activeElement.id'),'reading-state-resume',
      'a rejected restore returns keyboard focus to the resume control');
    assert.equal(await inFrame(id,initial),true,'corrupted state leaves the current view intact');

    // Navigating the SAME sandboxed iframe preserves its WindowProxy and opaque
    // event origin. An untrusted replacement document can echo a hello nonce
    // and transfer its own MessagePort; only the per-document token distinguishes
    // it from the reader. It must never receive a saved state, including when a
    // resume races navigation before the parent's load handler runs.
    await page.evaluate(`localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(stored))})`);
    await parentReady(id);
    assert(await page.evaluate('!document.getElementById("reading-state-resume").disabled'),
      'a valid bookmark is available immediately before navigating the iframe');
    const attackScript=`(()=>{
      const report=(kind,extra={})=>parent.postMessage({test:'reading-state-navigation',kind,...extra},'*');
      const observe=data=>{if(data?.action==='restore'||data?.state||data?.reader)report('state-leaked');};
      addEventListener('message',event=>{
        const request=event.data;observe(request);
        if(request?.channel!=='3dsl-reading-state'||request.action!=='hello')return;
        const connection=new MessageChannel();connection.port1.onmessage=event=>observe(event.data);connection.port1.start();
        parent.postMessage({channel:request.channel,protocol:request.protocol,workId:request.workId,requestId:request.requestId,
          action:'hello',ok:true,revision:${JSON.stringify(stored.revision)},token:'0'.repeat(64)},'*',[connection.port2]);
        report('fake-hello',{requestKeys:Object.keys(request)});
      });
      report('loaded',{href:location.href,hash:location.hash,adapter:!!window.__3dslReadingState});
    })();`;
    const attackHtml='<!doctype html><title>Untrusted replacement</title><p>Untrusted replacement</p><script>'+attackScript+'</script>';
    await page.evaluate(`(()=>{
      const frame=document.querySelector('[data-guided-stage] iframe');
      window.__bookmarkNavigationProbe={loaded:false,hello:false,leaks:0,opaque:false};
      addEventListener('message',event=>{
        const data=event.data;if(event.source!==frame.contentWindow||data?.test!=='reading-state-navigation')return;
        const result=window.__bookmarkNavigationProbe;result.opaque=event.origin==='null';
        if(data.kind==='loaded'){result.loaded=true;result.href=data.href;result.hash=data.hash;result.adapter=data.adapter;}
        if(data.kind==='fake-hello'){result.hello=true;result.requestKeys=data.requestKeys;}
        if(data.kind==='state-leaked')result.leaks++;
      });
      frame.srcdoc=${JSON.stringify(attackHtml)};
      document.getElementById('reading-state-resume').click();
    })()`);
    await waitFor(()=>page.evaluate('window.__bookmarkNavigationProbe.loaded && window.__bookmarkNavigationProbe.hello'),'untrusted navigation attempts a fake hello');
    await settle();await settle();
    const rejectedNavigation=await page.evaluate(`({...window.__bookmarkNavigationProbe,
      saveDisabled:document.getElementById('reading-state-save').disabled,
      resumeDisabled:document.getElementById('reading-state-resume').disabled})`);
    assert.equal(rejectedNavigation.opaque,true,'replacement keeps the real opaque sandbox');
    assert.equal(rejectedNavigation.href,'about:srcdoc');
    assert.equal(rejectedNavigation.hash,'');assert.equal(rejectedNavigation.adapter,false);
    assert.equal(rejectedNavigation.leaks,0,'neither a window message nor a forged port receives saved state');
    assert.equal(rejectedNavigation.saveDisabled,true,'untrusted hello cannot enable save');
    assert.equal(rejectedNavigation.resumeDisabled,true,'untrusted hello cannot enable resume');
    assert(!rejectedNavigation.requestKeys.includes('token')&&!rejectedNavigation.requestKeys.includes('state'),
      'parent hello discloses neither the authentication token nor saved state');
    await page.evaluate(`localStorage.removeItem(${JSON.stringify(storageKey)})`);
  }

  // These readers restore an open dialog or a separate exercise surface. Their
  // render functions normally focus a heading; a parent resume must keep the
  // saved page anchor focused while still restoring the live child surface.
  for(const id of ['26120301','26120302']){
    const storageKey='3dsl:reading-state:1:'+id;
    await parentReady(id);
    if(id==='26120301'){
      await frameClick(id,'#index');
      await waitFor(()=>inFrame(id,'document.getElementById("dialog").open && !!document.getElementById("nodeSearch")'),'time index dialog');
      await inFrame(id,`(() => {const input=document.getElementById('nodeSearch');input.value='1889';input.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
      await choose('#kindFilter','history',expression=>inFrame(id,expression));
      assert(await inFrame(id,'!!document.querySelector("#indexList [data-node=bergson]")'));
    }else{
      await frameClick(id,'#reading29-menu > summary');
      await frameClick(id,'#trial37-start');
      await frameClick(id,'[data-experience37="skip"]');
      await frameClick(id,'#conditions37 [data-condition37="1"]');
      await frameClick(id,'#evidence-unknown37');
    }
    await click(page,'#reading-state-save');await status('保存しました');
    const saved=await page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(storageKey)}))`);
    await parentReady(id);
    await frameClick(id,'#atlas-common-legend');
    await click(page,'#reading-state-resume');await status('戻りました');await settle();
    assert.equal(await page.evaluate('document.activeElement.id'),saved.page.anchor,
      id+' restores a child dialog or exercise without taking parent focus');
    assert.equal(await inFrame(id,'document.body.inert'),false);
    if(id==='26120301'){
      assert.deepEqual(await inFrame(id,`(() => ({open:document.getElementById('dialog').open,
        inert:document.getElementById('dialog').inert,query:document.getElementById('nodeSearch').value,
        kind:document.getElementById('kindFilter').value,found:!!document.querySelector('#indexList [data-node=bergson]')}))()`),
        {open:true,inert:false,query:'1889',kind:'history',found:true});
      await frameClick(id,'#closeDialog');
    }else{
      assert.deepEqual(await inFrame(id,'window.__3dslReadingState.capture().practice'),saved.reader.practice,
        'company exercise keeps the current condition, evidence, opened conditions and camera');
      assert(await inFrame(id,'document.body.classList.contains("trial37-active") && !document.getElementById("trial37").hidden'));
      await frameClick(id,'#exit37');
    }
    await click(page,'#reading-state-forget');await status('削除しました');
  }
  const blocked=await page.cmd('Page.addScriptToEvaluateOnNewDocument',{source:`const originalGet=Storage.prototype.getItem;Storage.prototype.getItem=function(key){if(String(key).startsWith('3dsl:reading-state:'))throw new DOMException('Blocked','SecurityError');return originalGet.call(this,key);};`});
  await go(page,'/library/26111901/');await status('保存領域を使えません');
  assert(await page.evaluate('document.querySelector("#reading-state-save").disabled'));
  await waitFor(()=>inFrame('26111901','true'),'reader still works with storage blocked');
  await frameClick('26111901','#entry button:first-child');
  assert.equal((await inFrame('26111901',causeView)).route,0);
  await page.cmd('Page.removeScriptToEvaluateOnNewDocument',{identifier:blocked.identifier});

  // Without scripts, the original guided reader remains available in exactly
  // one visible iframe; the empty scripted reader and save controls stay hidden.
  try{
    await page.cmd('Emulation.setScriptExecutionDisabled',{value:true});
    for(const id of ['26111901','26112101',...additionalCases.map(work=>work.id)]){
      await go(page,'/library/'+id+'/');
      const label=id+' at '+width+'px without JavaScript';
      const fallback=await page.evaluate(`(() => {
        const visible=element=>{
          if(!element)return false;
          const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
          return element.getClientRects().length>0&&rect.width>0&&rect.height>0&&style.visibility!=='hidden';
        };
        const frames=[...document.querySelectorAll('[data-guided-stage] iframe')],shown=frames.filter(visible);
        const primary=document.querySelector('[data-guided-stage] iframe[data-reading-src]'),frame=shown[0];
        const controls=document.getElementById('reading-state-controls');
        return {visibleCount:shown.length,
          primaryHidden:!!primary&&getComputedStyle(primary).display==='none'&&!visible(primary),
          readerUrlMatches:!!frame&&frame.src===new URL(${JSON.stringify('/library/'+id+'/read/')},location.href).href,
          title:frame?.title,expectedTitle:document.querySelector('h1').textContent.trim()+' 読解ガイド',
          sandbox:frame?.getAttribute('sandbox'),sameClasses:!!frame&&frame.className===primary?.className,
          controlsHidden:!!controls&&controls.hidden&&!visible(controls)};
      })()`);
      assert.equal(fallback.visibleCount,1,label+': one guided reader is visible');
      assert.equal(fallback.primaryHidden,true,label+': empty scripted reader is hidden');
      assert.equal(fallback.readerUrlMatches,true,label+': original reader URL is available');
      assert.equal(fallback.title,fallback.expectedTitle,label+': reader keeps its title');
      assert.equal(fallback.sandbox,'allow-scripts allow-popups allow-popups-to-escape-sandbox'+(id==='26120302'?' allow-downloads':''),label+': reader keeps its sandbox');
      assert.equal(fallback.sameClasses,true,label+': reader keeps its frame dimensions');
      assert.equal(fallback.controlsHidden,true,label+': unavailable save controls stay hidden');
    }
  }finally{
    await page.cmd('Emulation.setScriptExecutionDisabled',{value:false});
  }
}
