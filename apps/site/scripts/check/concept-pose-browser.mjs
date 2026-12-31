import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {serveBuild,waitFor,withBrowser} from './site-browser.mjs';

// Synthetic concepts exercise both domains without editing any Library model.
const poses=[
 {front:[0,1,0],up:[0,0,1],right:[-1,0,0]},
 {front:[1,0,0],up:[0,0,1],right:[0,1,0]},
 {front:[0,0,1],up:[-1,0,0],right:[0,1,0]},
];
const names=['存在構成','量の推移','質の変換','認識内容','意味変容','形式変換'];
const id=i=>'12000000-0000-4000-8000-'+String(i+1).padStart(12,'0');
const documentMeta={document_title:'概念文字姿勢の検査',document_uuid:id(100),version:'1.0.0',author:'3DSL-test',created_at:'2026-12-31T00:00:00Z',revised_at:'2026-12-31T00:00:00Z',schema_uri:'https://3dsl.jp/schemas/release/v2.1.0/3DSS.schema.json#v2.1.0'};
const model={document_meta:documentMeta,points:names.map((name,i)=>{
 const {front,up}=poses[i%3];
 return {meta:{uuid:id(i)},signification:{name},appearance:{position:[i<3?64:-64,0,52-52*(i%3)],frames:[0],marker:{primitive:'none',text:{content:name,size:16,font:'sans',color:i<3?'#FFCA86':'#80E3DC',writing_mode:'horizontal-tb',pose:{front,up}}}}};
})};
const fixture='/concept-pose.3dss.json';
// Observe the actual label meshes at the two registration sites. Test server
// injects a read-only reference capture; application files remain unchanged.
const fixtures=new Map([[fixture,Buffer.from(JSON.stringify(model))]]);
for(const [url,needle,probe] of [
 ['/preview-reconstruction/viewer/runtime/renderer/labels/labelRuntime.js','obj.userData.uuid = uuid;','(globalThis.__poseObserved ??= new Map()).set(uuid,obj);'],
 ['/preview-reconstruction/modeler_app/runtime/renderer/modelerRenderer.js','labelByUuid.set(u, sprite);','(globalThis.__poseObserved ??= new Map()).set(u,sprite);globalThis.__poseTestCamera=camera;'],
]){
 const src=await readFile(new URL('../../dist'+url,import.meta.url),'utf8');
 assert.equal(src.split(needle).length,2,url+' registration site');
 fixtures.set(url,Buffer.from(src.replace(needle,needle+probe)));
 const slash=url.lastIndexOf('/'),dir=url.slice(0,slash+1),stem=url.slice(slash+1,-3);
 for(const file of await readdir(new URL('../../dist'+dir,import.meta.url))){
  if(!file.startsWith(stem+'.')||file===stem+'.js'||!file.endsWith('.js'))continue;
  const hashed=await readFile(new URL('../../dist'+dir+file,import.meta.url),'utf8');
  assert.equal(hashed.split(needle).length,2,file);fixtures.set(dir+file,Buffer.from(hashed.replace(needle,needle+probe)));
 }
}
const server=await serveBuild(fixtures);
const ids=names.map((_,i)=>id(i));
const readMeshes=`const rows={};for(const key of ${JSON.stringify(ids)}){
 const o=w.__poseObserved?.get(key);if(!o)continue;
 const q=o.getWorldQuaternion(o.quaternion.clone()),v=(x,y,z)=>new o.position.constructor(x,y,z).applyQuaternion(q).toArray();
 rows[key]={front:v(0,0,1),up:v(0,1,0),right:v(1,0,0),mesh:o.isMesh===true,sprite:o.isSprite===true,map:!!o.material?.map,visible:o.visible&&!!o.parent,position:o.getWorldPosition(o.position.clone()).toArray()};
}return rows;`;
function expectVec(actual,expected,label){assert(actual?.every((x,i)=>Math.abs(x-expected[i])<1e-6),label+': '+JSON.stringify(actual));}
function verify(rows,stage){
 for(let i=0;i<6;i++){
  const r=rows[id(i)],e=poses[i%3];assert(r?.mesh&&!r.sprite&&r.map&&r.visible,stage+' visible textured plane '+i);
  for(const k of ['front','up','right'])expectVec(r[k],e[k],stage+' '+i+' '+k);
 }
}
try{
 for(const width of [1280,390]) for(const host of ['viewer','modeler'])await withBrowser(async page=>{
  const idFrame='app-'+host+'-iframe',target=server.origin+'/app/'+host+'/?model='+encodeURIComponent(fixture);
  await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
  await page.cmd('Page.navigate',{url:target});
  const run=code=>page.evaluate(`(async()=>{const iframe=document.getElementById('${idFrame}'),w=iframe.contentWindow,d=iframe.contentDocument,$=s=>d.querySelector(s);${code}})()`);
  await waitFor(async()=>{try{return await run(host==='viewer'?'return w.viewerDiagnostics?.snapshot()?.renderAvailable===true;':'return !!$("#modeler-root")?.__ownedHub;')}catch{return false}},host+' ready',45000);
  if(host==='modeler'){
   await run(`const {createHubCoreControllers}=await import('/preview-reconstruction/modeler_app/ui/hubFacade.js');w.poseCore=createHubCoreControllers($("#modeler-root").__ownedHub);await w.poseCore.ensureValidatorInitialized();`);
   await waitFor(()=>run('return w.poseCore.getDocument()?.points?.length===6;'),'modeler fixture loaded',45000);
   assert(await run('return w.poseCore.validateStrict(w.poseCore.getDocument())===true;'),'strict fixture validation');
  }
  const fresh=async(action,label)=>{
   await run(action);await new Promise(r=>setTimeout(r,350));
   await waitFor(async()=>{const rows=await run(readMeshes);return Object.keys(rows).length===6&&Object.values(rows).every(p=>p.map&&p.visible);},label,15000);
   const rows=await run(readMeshes);verify(rows,host+' '+width+' '+label);
   return rows;
  };
  if(host==='modeler'){
   await fresh('$("[data-action=fit-document]").click();','native initial fit');
   // Modeler starts on the -X side. Preserve that working view by default,
   // then explicitly examine the same +X,+Y,+Z reading side as Viewer NE.
   await run(`const h=$("#modeler-root").__ownedHub,v=h.getViewState();
    const distance=Math.hypot(...v.position.map((x,i)=>x-v.target[i]));
    w.poseNE={...v,position:v.target.map(x=>x+distance/Math.sqrt(3))};
    if(!h.setViewState(w.poseNE))throw Error("NE view unavailable");`);
  }
  const reset=host==='viewer'?'await w.viewerDiagnostics.cameraPreset(3);':'$("#modeler-root").__ownedHub.setViewState(w.poseNE);';
  const first=await fresh(reset,'initial/fit');
  const raw=()=>run(host==='viewer'?'return w.viewerDiagnostics.rawSnapshot().points.map(p=>p.appearance.marker.text);':'return w.poseCore.getDocument().points.map(p=>p.appearance.marker.text);');
  assert.deepEqual(await raw(),model.points.map(p=>p.appearance.marker.text));
  const cameraRead=host==='viewer'?'return w.viewerDiagnostics.snapshot().camera;':'return w.__poseTestCamera.position.toArray();';
  const firstCamera=await run(cameraRead);
  if(host==='modeler')assert(await run('const v=$("#modeler-root").__ownedHub.getViewState();return v.position.every((x,i)=>x>v.target[i]);'),'NE reading side');
  if(host==='viewer'){
   await fresh('await w.viewerDiagnostics.cameraOrbit(.3,.2);await w.viewerDiagnostics.cameraZoom(-.2);','orbit/zoom');
  }else{
   // Exercise the actual Modeler OrbitControls wheel path.
   await fresh(`const c=d.querySelector('canvas');c.dispatchEvent(new w.WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));`,'zoom');
  }
  const camera=await run(cameraRead);assert.notDeepEqual(camera,firstCamera,'camera moved');
  const restored=await fresh(reset,'restore');
  for(const key of ids)expectVec(restored[key].position,first[key].position,'stable label position');
  assert.deepEqual(await raw(),model.points.map(p=>p.appearance.marker.text),'camera must not change stored pose');
  if(process.env.POSE_SCREENSHOT_DIR){
   const {writeFile}=await import('node:fs/promises');
   const out=await page.cmd('Page.captureScreenshot',{format:'png'});await writeFile(process.env.POSE_SCREENSHOT_DIR+'/'+host+'-'+width+'.png',Buffer.from(out.data,'base64'));
  }
  if(host==='modeler'){
   // Inspect every point through the real property panel.
   for(let i=0;i<6;i++){
    await run('w.poseCore.setSelection(['+JSON.stringify(id(i))+']);');
    await waitFor(()=>run('return $("[data-role=prop-uuid]")?.textContent.trim()==='+JSON.stringify(id(i))+';'),'property selection');
    const values=await run(`return Object.fromEntries(['front','up'].map(k=>[k,['x','y','z'].map(a=>Number($('[data-role=prop-text-'+k+'-'+a+']').value))]));`);
    for(const k of ['front','up'])expectVec(values[k],poses[i%3][k],'Modeler property '+k);
   }
  }
  console.log('[concept-pose-browser] PASS',host,width,'six rendered text planes and world bases, camera, stored attributes'+(host==='modeler'?', property panel':''));
 });
}finally{await server.close();}
