import assert from 'node:assert/strict';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

// Place beside site-browser.mjs to use defaults, or supply the shared harness and
// the existing built site. No browser controller or application modification.
const harness=process.env.SITE_BROWSER_HARNESS
 ? pathToFileURL(path.resolve(process.env.SITE_BROWSER_HARNESS)).href
 : new URL('./site-browser.mjs',import.meta.url).href;
const {serveBuild,waitFor,withBrowser}=await import(harness);
const dist=process.env.MODEL_ALIGNMENT_DIST
 ? path.resolve(process.env.MODEL_ALIGNMENT_DIST)
 : fileURLToPath(new URL('../../dist/',harness));
const reportPath=process.env.MODEL_ALIGNMENT_REPORT;
const widths=[1280,390];
const cases=[
 {version:'2.0.0',source:'created_3points_2lines.3dss.json'},
 {version:'2.1.0',source:'group-example.3dss.json'},
];
const values=['left&baseline','left&middle','left&top','center&baseline','center&middle','center&top','right&baseline','right&middle','right&top',null];
const fixtures=new Map();
const fixtureMeta=new Map();
function id(index){return '11000000-0000-4000-8000-'+String(index+1).padStart(12,'0');}
function getPoint(doc,index){return doc.points.find(p=>p.meta.uuid===id(index));}
function getAlign(doc,index){const t=getPoint(doc,index)?.appearance?.marker?.text;return t&&Object.hasOwn(t,'align')?t.align:null;}
for(const c of cases){
 const doc=JSON.parse(await readFile(path.join(dist,'preview-reconstruction/models',c.source),'utf8'));
 assert(doc.document_meta.schema_uri.includes('/v'+c.version+'/'));
 const template=doc.points.find(p=>p.appearance?.marker?.text);
 assert(template);
 for(let i=0;i<values.length;i++){
  const point=structuredClone(template);
  point.meta.uuid=id(i);
  point.signification.name='P1 align case '+i;
  point.appearance.position=[i*64,64,64];
  point.appearance.marker.text.content='P1 align '+i;
  // Two different text layouts, without changing the expected layout on edits.
  point.appearance.marker.text.writing_mode=i%2?'vertical-rl':'horizontal-tb';
  if(values[i]===null) delete point.appearance.marker.text.align;
  else point.appearance.marker.text.align=values[i];
  doc.points.push(point);
 }
 const url='/p1-alignment-'+c.version+'.3dss.json';
 fixtures.set(url,Buffer.from(JSON.stringify(doc)));
 fixtureMeta.set(c.version,{url,doc});
}
const report={scope:'Actual Chromium standard Modeler host/iframe, DOM property inputs, Apply/Undo/Redo, schema validator, downloaded bytes and normal reopen. Synthetic DOM events; no native OS dialog/pointer-hit-test/physical Android claim.',widths,schemas:cases.map(c=>c.version),checks:[],fatal:[]};
function check(context,name,fn){
 try{fn();report.checks.push({context,check:name,status:'PASS'});return true;}
 catch(e){const error=String(e.message??e).slice(0,1000);report.checks.push({context,check:name,status:'FAIL',error});console.error('[FAIL]',context,name,error.split('\n')[0]);return false;}
}
const server=await serveBuild(fixtures,dist);
try {
 for(const width of widths) for(const c of cases){
  const context={width,schema:c.version};
  try{await withBrowser(async page=>{
   page.events.addEventListener('Page.javascriptDialogOpening',({detail})=>page.cmd('Page.handleJavaScriptDialog',{accept:detail.type==='beforeunload'||detail.type==='confirm'}).catch(()=>{}));
   await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
   const fmeta=fixtureMeta.get(c.version);
   const target=server.origin+'/app/modeler/?model='+encodeURIComponent(fmeta.url);
   await page.cmd('Page.navigate',{url:target});
   await waitFor(async()=>{try{return await page.evaluate(`location.href===${JSON.stringify(target)}&&!!document.querySelector('#app-modeler-iframe')?.contentDocument?.querySelector('#modeler-root')?.__ownedUi`)}catch{return false}},'standard Modeler iframe',45000);
   const run=code=>page.evaluate(`(async()=>{const f=document.getElementById('app-modeler-iframe'),d=f.contentDocument,w=f.contentWindow,$=s=>d.querySelector(s);const root=$('#modeler-root');const core=w.__alignmentCore;${code}})()`);
   await run(`
    const {createHubCoreControllers}=await import('/preview-reconstruction/modeler_app/ui/hubFacade.js');
    w.__alignmentCore=createHubCoreControllers(root.__ownedHub);
    await w.__alignmentCore.ensureValidatorInitialized();
    if(!w.__alignmentCore.isValidatorReady())throw Error('validator unavailable');
   `);
   await waitFor(()=>run(`return core.getDocument()?.points?.some(p=>p.meta.uuid===${JSON.stringify(id(9))});`),'URL-loaded authored fixture',45000);
   const snapshot=()=>run('return JSON.parse(JSON.stringify(core.getDocument()));');
   const settled=()=>run('await new Promise(resolve=>w.setTimeout(resolve,20));return true;');
   const raw=await snapshot();
   check(context,'model loaded via standard host, exact input schema',()=>assert.equal(raw.document_meta.schema_uri,fmeta.doc.document_meta.schema_uri));
   check(context,'fixture point align attributes preserved when loading',()=>assert.deepEqual(values.map((_,i)=>getAlign(raw,i)),values));
   if(!await run('return core.validateStrict(core.getDocument())===true;')) throw Error('initial fixture schema validation failed: '+JSON.stringify(await run('return core.getStrictErrors();')));
   const select=async i=>{
    await run(`core.setSelection([${JSON.stringify(id(i))}]);`);
    await waitFor(()=>run(`return $('[data-role=prop-panel]')&&!$('[data-role=prop-panel]').hidden&&$('[data-role=prop-uuid]').textContent.trim()===${JSON.stringify(id(i))};`),'property panel '+i,10000);
   };
   const change=async (role,value)=>{
    return run(`
     const field=$('[data-role='+${JSON.stringify(role)}+']');
     if(!field)throw Error('missing DOM field');
     for(let a=field.parentElement;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true;
     field.focus();field.value=${JSON.stringify(value)};
     field.dispatchEvent(new w.Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
     field.blur();return {value:field.value,selectedIndex:field.tagName==='SELECT'?field.selectedIndex:null};
    `);
   };
   const click=async name=>run(`
    const button=$('[data-action='+${JSON.stringify(name)}+']');
    if(!button||button.disabled)throw Error('disabled or missing '+${JSON.stringify(name)});
    button.click();
   `);
   const apply=async()=>{await click('prop-save');await settled();return snapshot();};
   const undo=async()=>{await click('undo');await settled();return snapshot();};
   const redo=async()=>{await click('redo');await settled();return snapshot();};
   // Each case returns the live document to the exact pre-edit state using
   // the application's real Undo button, not a reconstructed point.
   for(let i=0;i<values.length;i++){
    const cur=values[i],label=cur??'absent';
    const ctx={...context,value:label};
    await select(i);
    const ui=await run("const s=$('[data-role=prop-text-align]');return {value:s.value,index:s.selectedIndex,options:[...s.options].map(o=>o.value)};");
    check(ctx,'align UI shows model value, including default',()=>{assert.equal(ui.value,cur??'');assert(ui.index>=0);});
    if(i===0)check(context,'exactly nine align values and default are selectable',()=>assert.deepEqual([...ui.options].sort(),values.map(v=>v??'').sort()));
    const before=await snapshot();
    const expected=structuredClone(before);
    const name='unrelated-name-edit-'+i;
    getPoint(expected,i).signification.name=name;
    await change('prop-name',name);
    const untouched=await snapshot();
    check(ctx,'draft retains source document byte-for-content',()=>assert.deepEqual(untouched,before));
    const after=await apply();
    check(ctx,'unrelated Apply changes only name, retaining alignment',()=>assert.deepEqual(after,expected));
    const un=await undo();
    check(ctx,'unrelated Apply single Undo restores complete document',()=>assert.deepEqual(un,before));
    const re=await redo();
    check(ctx,'unrelated Apply Redo matches intended document',()=>assert.deepEqual(re,expected));
    const reset=await undo();
    if(!check(ctx,'unrelated Apply final Undo restores complete document',()=>assert.deepEqual(reset,before)))throw Error('failed to restore history after unrelated edit');
    // Cycle through all nine nonempty align values; change from absent/default
    // to left&baseline. When the option is missing the input check records it
    // and does not advance the test by blindly applying a different value.
    const next=values[(i+1)%9];
    await select(i);
    const alBefore=await snapshot();
    const set=await change('prop-text-align',next);
    const accepted=check(ctx,'explicit alignment target '+next+' available',()=>{assert.equal(set.value,next);assert(set.selectedIndex>=0);});
    if(!accepted){
      if(await run("return !$('[data-action=prop-discard]').disabled;")) await click('prop-discard');
      await settled();
      continue;
    }
    const alExpected=structuredClone(alBefore);
    getPoint(alExpected,i).appearance.marker.text.align=next;
    const alAfter=await apply();
    check(ctx,'explicit alignment Apply changes only align',()=>assert.deepEqual(alAfter,alExpected));
    const alUndo=await undo();
    check(ctx,'explicit alignment Undo restores previous value/absence',()=>assert.deepEqual(alUndo,alBefore));
    const alRedo=await redo();
    check(ctx,'explicit alignment Redo restores requested value',()=>assert.deepEqual(alRedo,alExpected));
    // Here the value is nonempty. Selecting the existing default explicitly
    // must remove only the align attribute, not conflate default with a value
    // or remove the text object. Undo then Redo must preserve absence.
    const defExpected=structuredClone(alExpected);
    delete getPoint(defExpected,i).appearance.marker.text.align;
    const ds=await change('prop-text-align','');
    check(ctx,'explicit default selectable',()=>{assert.equal(ds.value,'');assert(ds.selectedIndex>=0);});
    const defAfter=await apply();
    check(ctx,'explicit default Apply removes only align',()=>assert.deepEqual(defAfter,defExpected));
    const defUndo=await undo();
    check(ctx,'explicit default Undo restores explicit align',()=>assert.deepEqual(defUndo,alExpected));
    const defRedo=await redo();
    check(ctx,'explicit default Redo restores absence',()=>assert.deepEqual(defRedo,defExpected));
    await undo(); // Undo explicit default
    const alReset=await undo(); // Undo explicit align
    if(!check(ctx,'explicit two-step Undo restores entire input document',()=>assert.deepEqual(alReset,alBefore)))throw Error('failed to restore history after align/default edit');
   }
   const originalRestored=await snapshot();
   check(context,'all edits undone, complete fixture restored',()=>assert.deepEqual(originalRestored,raw));
   // Representative problematic alignment (left&top), actually save the
   // Modeler download and reopen its bytes via normal Open button. The
   // secure-context FSA picker substitute does not claim an OS-native dialog.
   await select(2);
   const saveBefore=await snapshot();
   const expectedSave=structuredClone(saveBefore);
   getPoint(expectedSave,2).signification.name='save-roundtrip';
   await change('prop-name','save-roundtrip');
   const saveAfter=await apply();
   check(context,'save representative unrelated edit retains left&top',()=>assert.deepEqual(saveAfter,expectedSave));
   await run("w.showSaveFilePicker=undefined;w.confirm=()=>true;");
   const beforeFiles=new Set(await readdir(page.downloads));
   await click('saveas');
   const filename=await waitFor(async()=>(await readdir(page.downloads)).find(f=>!beforeFiles.has(f)&&/^[a-f\d-]{36}$/.test(f)),'actual download',15000);
   await waitFor(()=>run("return !$('[data-action=saveas]').disabled;"),'save settle');
   const file=path.join(page.downloads,filename);
   const bytes=await readFile(file,'utf8'),downloaded=JSON.parse(bytes);
   check(context,'downloaded JSON equals current edited 3DSS document',()=>assert.deepEqual(downloaded,saveAfter));
   check(context,'download retains align without unexpected edits',()=>assert.deepEqual(downloaded,expectedSave));
   // From same-origin iframe, FSA opening is exercised by the normal Modeler
   // toolbar with the actual on-disk downloaded bytes as the file contents.
   await run(`
     const bytes=${JSON.stringify(bytes)};
     const picked=new w.File([bytes],'alignment-roundtrip.3dss.json',{type:'application/json'});
     w.showOpenFilePicker=async()=>[{name:picked.name,getFile:async()=>picked}];
   `);
   const epoch=await run('return core.getDocumentEpoch();');
   await click('open');
   await waitFor(()=>run(`return core.getDocumentEpoch()!==${epoch}&&core.getDocumentLabel()==='alignment-roundtrip.3dss.json';`),'normal Open reloads downloaded bytes',12000);
   const reopened=await snapshot();
   check(context,'reopened actual downloaded JSON matches bytes',()=>assert.deepEqual(reopened,downloaded));
   check(context,'save and reopen preserves intended left&top roundtrip',()=>assert.deepEqual(reopened,expectedSave));
   const clean=await run('return !core.isDirty()&&core.validateStrict(core.getDocument())===true;');
   check(context,'reopened document is clean and strict-valid',()=>assert(clean));
   console.log('[modeler-alignment] completed',width,c.version);
  });}catch(e){report.fatal.push({context,error:String(e?.stack||e)});console.error('[FATAL]',width,c.version,e?.stack||e);}
 }
}finally{
 await server.close();
 const passed=report.checks.filter(x=>x.status==='PASS').length,failed=report.checks.length-passed;
 report.summary={passed,failed,fatal:report.fatal.length,status:failed||report.fatal.length?'FAIL':'PASS'};
 if(reportPath)await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
 console.log('[modeler-alignment]',JSON.stringify(report.summary));
 if(report.summary.status==='FAIL') process.exitCode=1;
}
