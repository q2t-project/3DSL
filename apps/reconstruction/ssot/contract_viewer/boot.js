import {createFoldEvidence} from '../shared/foldEvidence.js';
const foldEvidence=createFoldEvidence(new URL('../shared/fold-catalog.json',location.href),{structural:true});
import { mountViewerHost } from '../viewer/viewerHost.js';
import { createCoreControllers } from '../modeler_app/runtime/core/coreControllers.js';
import { buildReadModel,validateReadModel } from './readModel.js';
import { createReadingIndex } from './readingIndex.js';
import { createViewerBridge } from './viewerBridge.js';
import { createBrowsingController } from './browsingController.js';
import { renderBrowsingInfo } from './browsingInfo.js';
import { attachReadingControls } from './readingControls.js';
import { attachMobileReading } from './mobileReading.js';
import { attachMobileGizmo } from './mobileGizmo.js';
import { receiveViewerSnapshot } from '../shared/viewerHandoff.js';
import { attachEntryInput, modelFromSearch, returnDestination } from './entryInput.js';
import { assertLocalFileSize } from '../shared/localFile.js';

const byId=id=>document.getElementById(id);
const readingTools=byId('reading-tools');
const resizeAfterToolsToggle=()=>window.dispatchEvent(new Event('resize'));
readingTools.addEventListener('toggle',resizeAfterToolsToggle);
byId('reading-results').addEventListener('toggle',resizeAfterToolsToggle);
const status=byId('contract-status'),input=byId('contract-open'),reading=byId('contract-reading');
const validator=createCoreControllers({emit(){}}).validator;
const searchInput=byId('reading-search'),frame=byId('reading-frame'),scope=byId('reading-scope');
const resultList=byId('reading-result-list'),results=byId('reading-results'),pages=byId('reading-result-pages');
let busy=false,lastModel=null,resultOffset=0,lastQuery='',lastSelectedId=null,lastInfoKey='',controller,controlsUI;
let activeHost=null;
const entryParams=new URLSearchParams(location.search);
if(entryParams.get('embed')==='1')document.body.classList.add('is-embed');
const peekMode=entryParams.get('viewerMode')==='peek';
if(peekMode)document.body.classList.add('reading-peek','is-embed');
const atlasEmbed = peekMode && entryParams.get('controls') === 'atlas';
const atlasOverview = byId('atlas-overview'), atlasFocus = byId('atlas-focus');
const returnLink=byId('reading-return'),returnUrl=returnDestination(entryParams,location);
const failureReturn=byId('reading-prompt-return');
if (returnUrl) {
  const from = new URL(returnUrl);
  for (const link of [returnLink, failureReturn]) {
    if (!link) continue;
    link.href = returnUrl;
    link.target = '_top';
    if (/^\/library\/?$/.test(from.pathname)) {
      link.textContent = from.searchParams.get('q')?.trim() ? '検索結果に戻る' : '作品一覧に戻る';
    } else if (/^\/library\/[0-9]{8}\/$/.test(from.pathname)) {
      link.textContent = '作品ページに戻る';
    }
  }
  if (returnLink) returnLink.hidden = false;
}
// Always derive the work from its own model, never from the return URL.
// The latter contributes only the Library filters and position.
const workPage = byId('reading-work-page'), workNotes = byId('reading-work-alternative');
function setWorkReadingLinks(source) {
  for (const link of [workPage, workNotes]) {
    link.hidden = true;
    link.removeAttribute('href');
  }
  if (!source) return;
  let url;
  try { url = new URL(source, location.href); } catch { return; }
  if (url.origin !== location.origin || url.username || url.password) return;
  const match = url.pathname.match(/^\/_data\/library\/([0-9]{8})\/model\.3dss\.json$/);
  if (!match) return;
  const detail = new URL('/library/' + match[1] + '/', location.href);
  if (returnUrl) {
    const from = new URL(returnUrl);
    const filters = /^\/library\/?$/.test(from.pathname) ? from.searchParams
      : new URLSearchParams(from.pathname === detail.pathname ? from.searchParams.get('list') || '' : '');
    const list = new URLSearchParams();
    for (const key of ['q', 'sort', 'page', 'scroll']) {
      if (filters.has(key)) list.set(key, filters.get(key));
    }
    if (filters.get('index') === '1') list.set('index', '1');
    if (list.size) detail.searchParams.set('list', list.toString());
  }
  workPage.href = detail.href;
  workPage.hidden = detail.href === returnUrl;
  workNotes.href = detail.href + '#work-notes';
  workNotes.hidden = false;
}
if (!entryParams.has('handoff')) setWorkReadingLinks(modelFromSearch(entryParams));
const mobile=attachMobileReading({getController:()=>controller,canRetryUrl:!entryParams.has('handoff')&&Boolean(modelFromSearch(entryParams))});
const mobileGizmo=attachMobileGizmo();
function showInformation(event) {
  if(!mobile.showInfo(event?.currentTarget))byId('contract-info').scrollIntoView({block:'start',behavior:'smooth'});
}
async function showSelected() {
  await controller.fitSelection();
  if(mobile.compact)mobile.show('diagram');
  else byId('viewer-canvas').scrollIntoView({block:'center',behavior:'smooth'});
}
let handoffReceiver=null,handoffPending=false;
let successfulLocalOpen=0;
const snapshotNotice=byId('reading-snapshot-notice');
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
const reportError=error=>{status.textContent=`操作を止めました: ${error?.message||error}`;mobile.reportFailure(status.textContent);};
const renderError=event=>reportError(new Error(event.detail?.message || '3D描画が停止しました。作品を開き直してください。'));
byId('viewer-canvas').addEventListener('viewer-render-error',renderError);
const act=action=>Promise.resolve().then(action).catch(reportError);
function renderResults(state,index) {
  if(state.query!==lastQuery){resultOffset=0;lastQuery=state.query;}
  const items=index?.search(state.query,{limit:50,offset:resultOffset})||[];
  byId('reading-result-summary').textContent=state.query?`検索結果 ${state.resultCount}件`:`要素一覧 ${state.resultCount}件`;
  resultList.replaceChildren();pages.replaceChildren();
  if(!items.length)resultList.append(el('p','一致する対象はありません。別の名前やIDで検索してください。'));
  for(const item of items) {
    const button=el('button');button.type='button';button.className='result-button';button.setAttribute('aria-current',String(item.id===state.selectedId));
    button.append(el('span',item.label),el('small',`${item.id} / 表示 ${item.frames.length?item.frames.join(', '):'すべて'}${item.placed?'':' / 図に出現なし'}`));
    button.addEventListener('click',()=>act(async()=>{await controller.select(item.id);if(mobile.compact)mobile.show('diagram');}));resultList.append(button);
  }
  if(state.resultCount>50) {
    const prev=el('button','前'),next=el('button','次');prev.type=next.type='button';prev.disabled=resultOffset===0;next.disabled=resultOffset+50>=state.resultCount;
    prev.addEventListener('click',()=>{resultOffset=Math.max(0,resultOffset-50);renderResults(controller.snapshot(),index);});next.addEventListener('click',()=>{resultOffset+=50;renderResults(controller.snapshot(),index);});
    pages.append(prev,el('small',`${resultOffset+1}–${Math.min(resultOffset+50,state.resultCount)} / ${state.resultCount}`),next);
  }
}
const infoKey=state=>JSON.stringify([state.fold,state.frame,state.selectedId,state.bridgeState?.selection?.visible,state.scope,state.scopeRootId,state.filters]);
function renderInfo(state) {
  lastInfoKey=infoKey(state);
  renderBrowsingInfo(reading,{model:controller?.getModel(),index:controller?.getIndex(),state,select:id=>act(()=>controller.select(id)),explore:id=>act(async()=>{await controller.explore(id);if(mobile.compact)mobile.show('diagram');}),fitSelection:()=>act(showSelected),
    focusComparison:(id,caseIndex)=>act(async()=>{
      await controller.setComparisonFocus(id,caseIndex);
      if(mobile.compact) mobile.show('diagram',{returnFocus:false});
    }),
  });
  const model=controller?.getModel()
  const q=model&&foldEvidence.projection(model,state.selectedId,state.frame)
  if(q&&state.filters.points&&state.filters.lines&&state.filters.aux){
    const section=el('section'),btn=el('button',state.fold?'群を展開':q.answer.mode==='structure-only'?'群を折り畳む（構成・接続）':'群を折り畳む')
    btn.id='g2fold';btn.onclick=()=>act(()=>controller.toggleFold());section.append(btn)
    if(state.fold){
      const a=q.answer
      section.append(el('p',a.label+' ・ '+q.projection.visible.size+'要素を図に保持'),el('p',a.statement))
      if(a.mode==='structure-only'){
        const members=new Set(a.memberIds),boundaries=new Set(a.boundaryLines);
        for(const {uuid,record} of a.records){
          const detail=el('details'),label=record?.signification?.name||record?.signification?.caption||uuid;
          detail.append(el('summary',(boundaries.has(uuid)?'外部接続：':members.has(uuid)?'構成：':'接続先・内部関係：')+label),el('pre',JSON.stringify(record,null,2)));
          section.append(detail);
        }
        const detail=el('details');detail.append(el('summary','所属・入れ子の原記録'),el('pre',JSON.stringify(a.groupRecords,null,2)));section.append(detail);
        const bases=el('details');bases.append(el('summary','比較・数量・座標条件の関連原記録'),el('pre',JSON.stringify(a.relatedRecords,null,2)));section.append(bases);
      }else{
      for(const o of a.points)section.append(el('p',o.name+'　'+o.quantities.map(v=>v.value+v.unit+'（Y '+v.basis.start+'〜'+v.basis.end+'）').join('、')))
      for(const f of [...a.inside,...a.outside])section.append(el('p',f.caption+'　'+f.from+(f.sense==='neutral'?' ｜ ':' → ')+f.to+'。'+f.memo))
      for(const b of [...a.internal,...a.external])section.append(el('p',b.label+'　'+b.witness+'。'+b.desc))
      if(a.comparison)section.append(el('p',a.comparison.held_constant),...a.comparison.cases.map(c=>el('p',c.label+'　'+c.condition)))
      }
    }
    reading.prepend(section)
  }
}
function renderControls(state,syncInfo=true) {
  controlsUI?.render(state);
  for(const key of ['points','lines','aux']){const node=byId(`reading-${key}`);if(typeof state.filters?.[key]==='boolean')node.checked=state.filters[key];}
  if(syncInfo&&infoKey(state)!==lastInfoKey)renderInfo(state);
}
function render(state) {
  const model=controller?.getModel(),index=controller?.getIndex(),entry=controller?.getEntry();const ready=!!model&&state.renderAvailable,modelChanged=model!==lastModel;
  if(modelChanged){lastModel=model;resultOffset=0;results.open=false;}
  if(state.selectedId!==lastSelectedId){lastSelectedId=state.selectedId;results.open=false;byId('contract-info').scrollTop=0;}
  byId('reading-file').textContent=state.label||'作品を開いてください';byId('reading-file').title=state.label||'';
  byId('reading-layout').classList.toggle('info-hidden',!state.infoOpen);byId('reading-info-toggle').setAttribute('aria-expanded',String(state.infoOpen));
  scope.value=state.scope;searchInput.value=state.query;
  renderControls(state,false);
  const warnings=model?.warnings||[];byId('reading-notices').hidden=!warnings.length;
  byId('reading-notice').textContent=`読み取りの注意 ${warnings.length}件`;byId('reading-notice-summary').textContent=warnings[0]||'';
  byId('reading-back').disabled=busy||!ready||!state.historyDepth;
  for(const id of ['reading-all','reading-search-button'])byId(id).disabled=busy||!ready;
  for(const id of ['reading-show','reading-explore'])byId(id).disabled=busy||!ready||!entry;
  byId('reading-selection-label').title=entry?.label||'';
  for(const id of ['reading-selection-info','reading-selection-show'])byId(id).disabled=busy||!ready||!entry;
  if (atlasEmbed) {
    byId('atlas-actions').hidden = !ready;
    atlasOverview.disabled = busy;
    atlasFocus.hidden = !state.bridgeState?.selection?.visible;
    atlasFocus.disabled = busy;
    atlasFocus.textContent = entry?.label ? `「${entry.label}」に寄る` : '選択に寄る';
  }
  scope.disabled=searchInput.disabled=busy||!ready;
  for(const key of ['points','lines','aux']){const node=byId(`reading-${key}`);node.checked=state.filters[key];node.disabled=busy||!ready;}
  input.disabled=busy||handoffPending;
  renderResults(state,index);
  if(modelChanged||infoKey(state)!==lastInfoKey)renderInfo(state);
  mobile.render({state,model,index,entry,busy});
  const activeComparison = state.comparisonFocus;
  const clearComparison = byId('reading-comparison-clear');
  clearComparison.hidden = !activeComparison;
  clearComparison.disabled = busy;
  if (activeComparison) byId('reading-selection').hidden = false;
  for (const button of reading.querySelectorAll('[data-comparison-id]')) {
    const pressed = button.dataset.comparisonId === activeComparison?.comparisonId &&
      Number(button.dataset.comparisonCase) === activeComparison.caseIndex;
    button.setAttribute('aria-pressed', String(pressed));
  }
}
controller=createBrowsingController({buildReadModel,createReadingIndex,foldEvidence,validateReadModel:model=>validateReadModel(model,validator),
  async mount(model) {
    const host=await mountViewerHost({document3dss:model.scene,modelLabel:model.sourceUrl||model.label,profile:'prod_full',readOnlyBrowsing:true,readingPresentation:atlasEmbed || undefined});
    try {const bridge=createViewerBridge(host,{scene:model.scene});await bridge.waitForPaint();activeHost=host;return {host,bridge};}catch(error){host.dispose();throw error;}
  },onChange:render,onControlsChange:renderControls,onStatus:(message,kind)=>{status.textContent=message;if(kind==='error')mobile.reportFailure(message);else mobile.refresh();},onBusy:value=>{busy=value;input.disabled=value||handoffPending;if(controller)render(controller.snapshot());}
});
// A position from the work page applies only to the first URL open. Opening a
// different file later, even the same model, starts a fresh reading session.
let initialAtlasFragment = peekMode ? '' : location.hash;
if (atlasEmbed) window.getAtlasViewFragment = () => controller.atlasViewFragment();
async function openFileText(text,label,sourceUrl) {
  // A deliberate local open supersedes a pending transfer. The receiver cannot
  // later replace the user's newly opened file or relabel it as a snapshot.
  handoffReceiver?.dispose();handoffReceiver=null;handoffPending=false;
  mobile.clearFailure();
  const atlasFragment = initialAtlasFragment;
  initialAtlasFragment = '';
  const result=await controller.openText(text,label,sourceUrl,atlasFragment);
  // A failed replacement retains the previous model and its navigation.
  if (result?.ok || !controller.getModel()) setWorkReadingLinks(sourceUrl);
  if(result?.ok===true){successfulLocalOpen++;snapshotNotice.hidden=true;mobile.show('diagram',{returnFocus:false});}
  return result;
}
const entryInput=attachEntryInput({openText:openFileText,reportError,readDebugPose:options=>activeHost?.hub?.getDebugPoseSnapshot?.(options)??null});
controlsUI=attachReadingControls({getController:()=>controller,getBusy:()=>busy,allowKeyboard:()=>!mobile.compact||mobile.panel==='diagram',act});
byId('reading-notice').addEventListener('click',()=>{showInformation();byId('reading-capabilities')?.scrollIntoView({block:'start',behavior:mobile.compact?'instant':'smooth'});});
byId('reading-back').addEventListener('click',()=>act(()=>controller.back()));
byId('reading-show').addEventListener('click',()=>act(showSelected));
atlasOverview.addEventListener('click',()=>act(()=>controller.fitAll({keepScope:true})));
atlasFocus.addEventListener('click',()=>act(()=>controller.fitSelection({keepScope:true})));
byId('reading-all').addEventListener('click',()=>act(()=>controller.fitAll()));
byId('reading-explore').addEventListener('click',()=>act(()=>controller.explore()));
byId('reading-info-toggle').addEventListener('click',()=>{if(mobile.compact){showInformation();}else controller.setInfoOpen(!controller.snapshot().infoOpen);});
byId('reading-comparison-clear').addEventListener('click',()=>act(async()=>{
  await controller.setComparisonFocus(null);
  byId('viewer-canvas').focus({preventScroll:true});
}));
byId('reading-selection-info').addEventListener('click',showInformation);
byId('reading-selection-back').addEventListener('click',()=>act(()=>controller.back()));
byId('reading-selection-show').addEventListener('click',()=>act(showSelected));
scope.addEventListener('change',()=>act(()=>controller.setScope(scope.value)));
for(const key of ['points','lines','aux'])byId(`reading-${key}`).addEventListener('change',event=>act(()=>controller.setFilters({[key]:event.target.checked})));
byId('reading-search-form').addEventListener('submit',event=>{event.preventDefault();act(async()=>{await controller.search(searchInput.value);results.open=true;});});
searchInput.addEventListener('search',()=>{if(!searchInput.value)act(()=>controller.search(''));});
input.addEventListener('change',event=>{
  const file=event.target.files?.[0];if(!file){controller.cancelOpen();return;}
  act(async()=>{
    try {entryInput.cancel();assertLocalFileSize(file);const text=await file.text();await openFileText(text,file.name);}
    finally {input.value='';}
  });
});
input.addEventListener('cancel',()=>controller.cancelOpen());
// Bounded inspection: original data is copied out; no edit/save or renderer mutator is exposed.
window.contractViewerSnapshot=()=>controller.rawSnapshot();
window.viewerDiagnostics=Object.freeze({
  openText:(text,label)=>{entryInput.cancel();return openFileText(text,label);},cancelOpen:()=>controller.cancelOpen(),select:id=>controller.select(id),search:q=>controller.search(q),
  explore:id=>controller.explore(id),back:()=>controller.back(),setFrame:n=>controller.setFrame(n),setScope:s=>controller.setScope(s),setFilters:f=>controller.setFilters(f),
  fitSelection:()=>controller.fitSelection(),fitAll:()=>controller.fitAll(),snapshot:()=>controller.snapshot(),getState:()=>controller.snapshot(),rawSnapshot:()=>controller.rawSnapshot(),
  frameFirst:()=>controller.frameFirst(),frameLast:()=>controller.frameLast(),frameStep:delta=>controller.frameStep(delta),setPlaying:playing=>controller.setPlaying(playing),
  cameraReset:()=>controller.cameraReset(),cameraPreset:index=>controller.cameraPreset(index),cameraZoom:delta=>controller.cameraZoom(delta),cameraOrbit:(dx,dy)=>controller.cameraOrbit(dx,dy),
  setAutoOrbit:options=>controller.setAutoOrbit(options),enterMicro:()=>controller.enterMicro(),exitMicro:()=>controller.exitMicro(),setViewerSettings:settings=>controller.setViewerSettings(settings),
  info:async id=>{if(id!==undefined)await controller.select(id);else renderInfo(controller.snapshot());await controller.whenIdle();await controller.waitForPaint();return reading.textContent;}
});
window.viewerBootReady=(async()=>{
  render(controller.snapshot());
  const params=entryParams;
  if(params.has('handoff')) {
    handoffPending=true;input.disabled=true;mobile.refresh();
    handoffReceiver=receiveViewerSnapshot({
      async openText(text,label) {
        const localVersion=successfulLocalOpen;
        const result=await controller.openText(text,label);
        // A later invalid local open preserves this model, so its provenance
        // must remain visible even if that open cancelled the acknowledgement.
        if(result?.ok===true&&successfulLocalOpen===localVersion)snapshotNotice.hidden=false;
        return result;
      },
      onStatus:message=>{status.textContent=message;},
      onSnapshot:()=>{snapshotNotice.hidden=false;},
    });
    try {
      const result=await handoffReceiver.ready;
      if(!result.ok&&handoffReceiver)mobile.reportFailure(result.error);
      return result;
    } finally {handoffPending=false;input.disabled=busy;mobile.refresh();}
  }
  const modelUrl=modelFromSearch(params)||(peekMode?'/3dss/scenes/top/top.3dss.json':null);
  return modelUrl?entryInput.openUrl(modelUrl):{ok:true,empty:true};
})();
function leaveReader(event) {
  // Back/forward cache freezes this document, including the running Viewer.
  if (event.persisted) return;
  window.removeEventListener('pagehide', leaveReader);
  byId('viewer-canvas').removeEventListener('viewer-render-error', renderError);
  readingTools.removeEventListener('toggle', resizeAfterToolsToggle);
  entryInput.dispose();
  mobile.dispose();
  mobileGizmo.dispose();
  handoffReceiver?.dispose();
  controlsUI.dispose();
  controller.dispose();
}
window.addEventListener('pagehide', leaveReader);
