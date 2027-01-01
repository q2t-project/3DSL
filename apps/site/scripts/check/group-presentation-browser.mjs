import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {serveBuild,waitFor,withBrowser} from './site-browser.mjs';
import {fixture} from './group-presentation.mjs';
const route='/group-presentation.3dss.json';
const fixtures=new Map([[route,Buffer.from(JSON.stringify(fixture))]]);
// Observe the live layer created by each standard renderer, not a separate specimen.
for(const [url,needle] of [
 ['/preview-reconstruction/viewer/runtime/renderer/context.js','const groupPresentation = createGroupPresentationLayer(THREE,scene);'],
 ['/preview-reconstruction/modeler_app/runtime/renderer/modelerRenderer.js','const groupPresentation = createGroupPresentationLayer(THREE,scene,{outlines:false});']
]){
 const dir=url.slice(0,url.lastIndexOf('/')+1),stem=url.slice(url.lastIndexOf('/')+1,-3);
 for(const file of await readdir(new URL('../../dist'+dir,import.meta.url))){
  if(file!==stem+'.js'&&!(file.startsWith(stem+'.')&&file.endsWith('.js')))continue;
  const source=await readFile(new URL('../../dist'+dir+file,import.meta.url),'utf8');
  assert.equal(source.split(needle).length,2,file+' active layer registration');
  fixtures.set(dir+file,Buffer.from(source.replace(needle,needle+'globalThis.__grammarLayer=groupPresentation;')));
 }
}
const server=await serveBuild(fixtures);
const expected=fixture.surfaces.slice(0,2).map(s=>s.meta.uuid).sort();
try{
 for(const width of [1280,390])for(const host of ['viewer','modeler'])await withBrowser(async page=>{
  const frame='app-'+host+'-iframe';
  await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
  await page.cmd('Page.navigate',{url:server.origin+'/app/'+host+'/?model='+encodeURIComponent(route)});
  const run=code=>page.evaluate(`(async()=>{const f=document.getElementById('${frame}'),w=f.contentWindow,d=f.contentDocument,$=s=>d.querySelector(s);${code}})()`);
  await waitFor(async()=>{try{return await run('return w.__grammarLayer?.snapshot().filter(x=>x.type==="join"&&x.visible).length===2;')}catch{return false}},host+' joined fixture',45000);
  const snapshot=()=>run('return w.__grammarLayer.snapshot();');
  const initial=await snapshot();
  const joins=initial.filter(x=>x.type==='join');
  assert.equal(joins.length,2);
  const shared=joins.find(x=>JSON.stringify(x.ids)===JSON.stringify(expected));
  assert.deepEqual(shared.renderedVertices,[0,0,0,20,0,0,0,0,20]);
  assert.equal(shared.groups.length,2);
  assert.equal(initial.filter(x=>x.type==='label').length,4);
  const semantic=host==='viewer'?'return w.viewerDiagnostics.rawSnapshot();':'return w.poseCore.getDocument();';
  if(host==='modeler'){
   await run(`const {createHubCoreControllers}=await import('/preview-reconstruction/modeler_app/ui/hubFacade.js');w.poseCore=createHubCoreControllers($("#modeler-root").__ownedHub);await w.poseCore.ensureValidatorInitialized();`);
   assert(await run('return w.poseCore.validateStrict(w.poseCore.getDocument())===true;'));
  }
  const before=await run(semantic);
  const camera=host==='viewer'?'return w.viewerDiagnostics.snapshot().camera;':'return $("#modeler-root").__ownedHub.getViewState();';
  const view=await run(camera);
  if(host==='viewer'){
   await run('await w.viewerDiagnostics.setFilters({aux:false});');
   await waitFor(async()=>!(await snapshot()).some(x=>x.type==='join'&&x.visible),'aux off');
   assert.deepEqual(await run(camera),view);
   await run('await w.viewerDiagnostics.setFilters({aux:true});');
   await waitFor(async()=> (await snapshot()).filter(x=>x.type==='join'&&x.visible).length===2,'aux restored');
   await run('await w.viewerDiagnostics.setViewerSettings({worldAxesMode:1});');
   assert.deepEqual(await run(camera),view);
   await run('await w.viewerDiagnostics.cameraOrbit(.3,.2);');
  }else{
   await run(`w.poseCore.setUiState({explorationScope:${JSON.stringify(fixture.groups[1].element_refs)}});`);
   await waitFor(async()=> (await snapshot()).filter(x=>x.type==='join'&&x.visible).length===1,'explicit group scope');
   assert.deepEqual(await run(camera),view);
   await run('w.poseCore.setUiState({explorationScope:null,worldAxisMode:"off"});');
   await waitFor(async()=> (await snapshot()).filter(x=>x.type==='join'&&x.visible).length===2,'scope restored');
   assert.deepEqual(await run(camera),view);
   await run('const h=$("#modeler-root").__ownedHub,v=h.getViewState();h.setViewState({...v,position:[v.target[0]+100,v.target[1],v.target[2]+.1]});');
  }
  await waitFor(async()=>JSON.stringify(await run(camera))!==JSON.stringify(view),'orbit changed camera');
  assert.deepEqual(await snapshot(),initial,'world-fixed geometry and labels after orbit');
  assert.deepEqual(await run(semantic),before,'no original data change');
  const screenshot=await page.cmd('Page.captureScreenshot',{format:'png'});
  assert(screenshot.data.length>1000);
  const out=new URL('../../ci-logs/',import.meta.url);
  await mkdir(out,{recursive:true});
  await writeFile(new URL('group-presentation-'+host+'-'+width+'.png',out),Buffer.from(screenshot.data,'base64'));
  console.log(host,width,'A/shared/nested/group label/visibility/camera/original PASS');
 });
}finally{await server.close();}
