import {topology,localScope} from '../shared/fold.js';
import { captureAtlasView, readAtlasView } from './atlasView.js';

// Read-only browsing state. All operations use the same path as UI and diagnostics.
const clone = value => value == null ? value : structuredClone(value);
const framesFor = entry => Array.isArray(entry?.frames) ? entry.frames : [];
export function createBrowsingController({buildReadModel, validateReadModel, createReadingIndex, foldEvidence={prepare:async()=>{},projection:()=>null}, mount, onChange=()=>{}, onControlsChange=()=>{}, onStatus=()=>{}, onBusy=()=>{}}) {
  let model=null,index=null,host=null,bridge=null,unsubscribe=null,loading=false,disposed=false,suppressPick=false;
  let state={comparisonFocus:null,label:'',format:null,selectedId:null,query:'',frame:0,scope:'all',scopeRootId:null,filters:{points:true,lines:true,aux:true},infoOpen:true};
  let history=[],queue=Promise.resolve();
  const current=()=>index?.get(state.selectedId)||null;
  const geometry=entry=>entry?.sceneIds|| (entry?.uuid?[entry.uuid]:[]);
  const bridgeSnapshot=()=>bridge?.snapshot?.()||null;
  function snapshot() {const b=bridgeSnapshot();return {...clone(state),frame:b?.frame??state.frame,filters:clone(b?.filters||state.filters),controls:clone(b?.controls||null),camera:clone(b?.camera||null),bridgeState:clone(b),historyDepth:history.length,resultCount:index?.searchCount(state.query)||0,resultIds:index?.search(state.query,{limit:100}).map(e=>e.id)||[],entryCount:index?.count||0,loading,renderAvailable:!!bridge};}
  function syncRuntime() {const b=bridgeSnapshot();if(Number.isInteger(b?.frame))state.frame=b.frame;if(b?.filters)state.filters=clone(b.filters);}
  const notify=()=>onChange(snapshot());
  const serial=fn=>{const task=queue.then(()=>{if(disposed)throw new Error('Viewerを終了しています。');return fn();});queue=task.catch(()=>{});return task;};
  async function painted() {await bridge?.waitForPaint?.();}
  async function run(fn) {suppressPick=true;try {syncRuntime();const result=await fn();await painted();syncRuntime();notify();return result;}finally{suppressPick=false;}}
  function scopeIds() {
    if(state.scope!=='related')return null;
    const entry=index.get(state.scopeRootId)||current();if(!entry)return [];
    if(entry.kind==='group'&&state.fold===entry.id){
      const q=foldEvidence.projection(model,entry.id,state.frame)
      if(q)return [...q.projection.visible]
    }
    if(entry.kind==='group')return [...localScope(topology(model.scene),entry.id)]
    const ids=new Set(geometry(entry));
    for(const edge of index.neighbors(entry.id)) {
      const e=index.get(edge.toId);for(const id of geometry(e))ids.add(id);
      if(edge.lineUuid)ids.add(edge.lineUuid);
    }
    return [...ids];
  }
  async function applyState({camera=null}={}) {
    const entry=current(),uuid=entry?.kind==='group'?null:entry?.uuid;
    const kind=uuid?['points','lines','aux','surfaces'].find(k=>(model.scene[k]||[]).some(e=>e.meta.uuid===uuid)):null;
    const previous=bridge.snapshot();
    await bridge.restore({...previous,frame:state.frame,filters:state.filters,scope:scopeIds(),selection:uuid?{uuid,kind:kind==='surfaces'?'aux':kind}:null,controls:previous.controls?{...previous.controls,mode:'macro',focusUuid:null}:undefined,...(camera?{camera}:{})});
  }
  function subscribe() {
    const stopSelection=bridge.subscribe(selection=>{
      if(suppressPick||loading||disposed)return;
      const entry=selection?.uuid?index.get(selection.uuid):null;
      if(state.selectedId===(entry?.id||null))return;
      if(state.fold){void select(entry?.id||null);return;}
      // Picking changes the reading target, not the explicitly chosen panel layout.
      state.selectedId=entry?.id||null;notify();
    });
    const stopControls=bridge.subscribeState?.(()=>{
      if(suppressPick||loading||disposed)return;
      syncRuntime();
      if(state.fold&&(!foldEvidence.projection(model,state.fold,state.frame)||!state.filters.points||!state.filters.lines||!state.filters.aux)){
        void serial(()=>run(async()=>{await unfold()})).catch(error=>onStatus(String(error),'error'));
      }
      onControlsChange(snapshot());
    });
    unsubscribe=()=>{stopSelection?.();stopControls?.();};
  }
  async function openText(text,label='作品.json',sourceUrl=null,atlasFragment='') {
    return serial(async()=>{
      if(loading)return {ok:false,error:'読込中です。'};
      loading=true;onBusy(true);onStatus('作品の形式と接続を確認しています。');
      const previous={model,index,state:clone(state),history:clone(history),bridgeState:bridgeSnapshot()};let oldDisposed=false;
      try {
        const next=buildReadModel(text);next.sourceUrl=sourceUrl;await validateReadModel(next);await foldEvidence.prepare(next);const nextIndex=createReadingIndex(next);
        unsubscribe?.();unsubscribe=null;bridge?.dispose?.();host?.dispose?.();bridge=null;host=null;oldDisposed=true;
        const mounted=await mount(next);host=mounted.host;bridge=mounted.bridge;await painted();
        model=next;index=nextIndex;history=[];
        const initialState=bridge.snapshot?.();
        const initialFrame=initialState?.frame;
        const atlasView=readAtlasView(atlasFragment,next,nextIndex,initialState?.controls?.frameRange);
        state={comparisonFocus:null,label,format:next.format,selectedId:null,query:'',frame:Number.isInteger(initialFrame)?initialFrame:(nextIndex.allFrames.includes(0)?0:(nextIndex.allFrames[0]??0)),scope:'all',scopeRootId:null,filters:{points:true,lines:true,aux:true},infoOpen:true};
        await run(() => {
          if (atlasView) {
            state.frame = atlasView.frame;
            state.selectedId = atlasView.selectedId;
          }
          return applyState({ camera: atlasView?.camera });
        });
        subscribe();onStatus(`${label} — ${next.typeLabel}を読取専用で開きました。`);
        return {ok:true,format:next.format};
      } catch(error) {
        let restored=!oldDisposed;
        if(oldDisposed&&previous.model) {
          try {bridge?.dispose?.();host?.dispose?.();const mounted=await mount(previous.model);host=mounted.host;bridge=mounted.bridge;model=previous.model;index=previous.index;state=previous.state;history=previous.history;await bridge.restore(previous.bridgeState);subscribe();restored=true;}
          catch(_) {bridge?.dispose?.();host?.dispose?.();bridge=null;host=null;model=previous.model;index=previous.index;state=previous.state;history=previous.history;}
        }
        onStatus(`読込を止めました: ${error?.message||error}${previous.model?(restored?'。前の閲覧状態を保持しています。':'。前の作品記録は保持していますが、描画の復元に失敗しました。作品を開き直してください。'):''}`,'error');
        return {ok:false,error:String(error?.message||error),restored};
      } finally {loading=false;onBusy(false);notify();}
    });
  }
  const requireReady=()=>{if(!model||!bridge)throw new Error('作品を開いてください。');};
  async function unfold(){if(state.fold){state.fold=null;await bridge.setScope(scopeIds())}}
  function toggleFold(){return serial(()=>run(async()=>{
    const e=current()
    if(!e||e.kind!=='group'||!foldEvidence.projection(model,e.id,state.frame))throw Error('省略根拠がありません')
    if(!state.filters.points||!state.filters.lines||!state.filters.aux)throw Error('点・線・補助要素を表示してください')
    state.scope='related';state.scopeRootId=e.id;state.fold=state.fold?null:e.id
    await bridge.setScope(scopeIds())
  }))}
  async function select(id) {return serial(()=>run(async()=>{requireReady();await unfold();const entry=id==null?null:index.get(id);if(id!=null&&!entry)throw new Error('この対象は見つかりません。');state.selectedId=entry?.id||null;await bridge.select(entry?.kind==="group"?null:entry?.uuid||null,entry?.kind);return clone(entry);}));}
  async function search(query) {return serial(()=>run(async()=>{requireReady();state.query=String(query||'');return index.search(state.query,{limit:100});}));}
  async function setFrame(frame) {return serial(()=>run(async()=>{requireReady();await unfold();const value=Number(frame),range=bridge.snapshot().controls?.frameRange||{min:Math.min(...index.allFrames),max:Math.max(...index.allFrames)};if(!Number.isInteger(value)||value<range.min||value>range.max)throw new Error('表示範囲内の整数を指定してください。');await bridge.setFrame(value);state.frame=value;}));}
  async function setScope(scope) {return serial(()=>run(async()=>{requireReady();if(!['all','related'].includes(scope))throw new Error('不明な範囲です。');if(scope==='related'&&!current())throw new Error('範囲の中心にする対象を選んでください。');state.fold=null;state.scope=scope;state.scopeRootId=scope==='related'?state.selectedId:null;await bridge.setScope(scopeIds());}));}
  async function setFilters(filters) {return serial(()=>run(async()=>{requireReady();await unfold();for(const key of ['points','lines','aux'])if(typeof filters?.[key]==='boolean')state.filters[key]=filters[key];await bridge.setFilters(state.filters);}));}
  function setComparisonFocus(comparisonId, caseIndex) {
    return serial(() => run(async () => {
      requireReady();
      await unfold();
      if (comparisonId == null) {
        await bridge.setComparisonFocus(null);
        state.comparisonFocus = null;
        return;
      }
      const comparison = model.scene.comparisons?.find(item => item.id === comparisonId);
      const focusCase = Number.isInteger(caseIndex) ? comparison?.cases[caseIndex] : null;
      if (!focusCase) throw new Error('前景化する比較項目が見つかりません。');
      if (!focusCase.element_refs.some(bridge.isVisible)) {
        throw new Error('現在の表示範囲に、この比較項目の要素がありません。');
      }
      await bridge.setComparisonFocus(focusCase.element_refs);
      state.comparisonFocus = { comparisonId, caseIndex };
    }));
  }
  function pushHistory() {syncRuntime();history.push({state:clone(state),bridgeState:bridgeSnapshot()});if(history.length>50)history.shift();}
  async function explore(id) {return serial(()=>run(async()=>{
    requireReady();const entry=index.get(id||state.selectedId);if(!entry)throw new Error('接続先を選んでください。');
    pushHistory();
    state.selectedId=entry.id;state.query='';state.fold=null;state.scope='related';state.scopeRootId=entry.id;
    const frames=framesFor(entry);if(frames.length&&!frames.includes(state.frame))state.frame=frames[0];
    // A followed target is explicitly revealed even when its type was hidden.
    for(const key of ['points','lines','aux'])state.filters[key]=true;
    await applyState();if(geometry(entry).length)await bridge.fitSelection(geometry(entry));return clone(entry);
  }));}
  async function back() {return serial(()=>run(async()=>{requireReady();const previous=history.pop();if(!previous)return false;state=previous.state;await bridge.restore(previous.bridgeState);return true;}));}
  function fitSelection({keepScope = false} = {}) {
    return serial(() => run(async () => {
      requireReady();
      const entry = current(), ids = entry?.kind==='group'?[...localScope(topology(model.scene),entry.id)]:entry && geometry(entry);
      if (!ids?.length) { onStatus('この記録には表示できる図形がありません。'); return false; }
      pushHistory();
      if (!keepScope) {
        const frames = framesFor(entry);
        if (frames.length && !frames.includes(state.frame)) state.frame = frames[0];
        state.fold=null;state.scope = 'all';
        state.scopeRootId = null;
        state.filters = {points:true, lines:true, aux:true};
        await applyState();
      }
      await bridge.fitSelection(ids, { keepScope });
      return true;
    }));
  }
  function fitAll({keepScope = false} = {}) {
    return serial(() => run(async () => {
      requireReady();
      pushHistory();
      if (!keepScope) {
        state.fold=null;state.scope = 'all';
        state.scopeRootId = null;
        await bridge.setScope(null);
      }
      await bridge.fitAll({ keepScope });
    }));
  }
  // Buttons and keys use these same serialized commands. They affect viewing state only.
  const command=(method,...args)=>serial(()=>run(async()=>{requireReady();if(typeof bridge[method]!=='function')throw new Error('この閲覧操作は利用できません。');if(['frameFirst','frameLast','frameStep','setPlaying'].includes(method))await unfold();return bridge[method](...args);}));
  const frameFirst=()=>command('frameFirst'),frameLast=()=>command('frameLast'),frameStep=delta=>command('frameStep',delta);
  const setPlaying=enabled=>command('setPlaying',!!enabled);
  const cameraReset=()=>command('cameraReset'),cameraPreset=index=>command('cameraPreset',index);
  const cameraZoom=delta=>command('cameraZoom',delta),cameraOrbit=(dx,dy)=>command('cameraOrbit',dx,dy);
  const setAutoOrbit=options=>command('setAutoOrbit',options),setViewerSettings=settings=>command('setViewerSettings',settings);
  const exitMicro=()=>command('exitMicro');
  async function enterMicro() {return serial(()=>run(async()=>{
    requireReady();const entry=current();
    if(!entry?.uuid||bridge.snapshot()?.selection?.visible===false)throw new Error('図に表示されている対象を選んでください。「選択を表示」で確認できます。');
    return bridge.enterMicro();
  }));}
  function setInfoOpen(open) {state.infoOpen=!!open;notify();}
  function cancelOpen() {onStatus(model?'ファイル選択を取り消しました。前の閲覧状態を保持しています。':'ファイル選択を取り消しました。');return {ok:false,canceled:true};}
  function atlasViewFragment() {
    if (!bridge || loading) return '';
    const view = bridge.snapshot();
    // A native canvas pick can precede the next rendered selection notification.
    // Keep the semantic reading ID if it already refers to that same geometry.
    const picked = view.selection?.uuid ?? null;
    const id = picked === (current()?.uuid ?? null) ? state.selectedId : (index.get(picked)?.id ?? null);
    return captureAtlasView(model, view, id);
  }
  function rawSnapshot() {return clone(model?.rawSnapshot??null);}
  function dispose() {disposed=true;unsubscribe?.();bridge?.dispose?.();host?.dispose?.();}
  return {toggleFold,openText,cancelOpen,select,search,setFrame,setScope,setFilters,setComparisonFocus,explore,back,fitSelection,fitAll,frameFirst,frameLast,frameStep,setPlaying,cameraReset,cameraPreset,cameraZoom,cameraOrbit,setAutoOrbit,setViewerSettings,enterMicro,exitMicro,setInfoOpen,snapshot,atlasViewFragment,rawSnapshot,dispose,getModel:()=>model,getIndex:()=>index,getEntry:()=>current(),whenIdle:()=>queue,waitForPaint:painted};
}
