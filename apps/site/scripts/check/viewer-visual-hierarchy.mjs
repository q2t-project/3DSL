import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {hierarchyForSizes,createVisualHierarchy} from '../../../reconstruction/ssot/viewer/runtime/renderer/visualHierarchy.js';
import * as THREE from '../../../reconstruction/ssot/vendor/three/build/three.module.js';
import {serveBuild,withBrowser,waitFor} from './site-browser.mjs';

const plan=hierarchyForSizes(new Map([['a',32],['b',32],['c',16],['d',8],['e',4],['f',4],['g',2]]));
assert.equal(plan.width('a','b'),2.10);assert.equal(plan.width('a','c'),1.15);assert.equal(plan.width('c','d'),.62);
assert.equal(plan.width('x','a'),null);assert.deepEqual([...plan.prominent],['a','b']);
const flat=hierarchyForSizes(new Map([['a',16],['b',16],['c',16],['d',8]]));
assert.equal(flat.width('a','b'),1.15);assert.equal(flat.width('c','d'),.75);assert.equal(flat.prominent.size,0);
assert.equal(hierarchyForSizes(new Map()).width('a','b'),null);

const point=(uuid,size)=>({meta:{uuid},appearance:{marker:{text:{size,content:uuid}}}});
const points=[point('a',32),point('b',32),point('c',16),point('d',8),point('e',4),point('f',4),point('g',2)];
const edge=(uuid,a,b,extra={})=>({meta:{uuid},appearance:{end_a:{ref:a},end_b:{ref:b},...extra}});
const lines=[edge('main','a','b'),edge('secondary','a','c'),edge('detail','e','f'),
  edge('quantity','a','b'),edge('coordinates','a','missing'),edge('poly','a','b',{line_type:'polyline'}),
  edge('double','a','b',{line_style:'double'})];
const maps={points:new Map(points.map(p=>[p.meta.uuid,new THREE.Object3D()])),lines:new Map()};
for(const l of lines){
  const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,100,0,0],3));
  const m=new THREE.LineDashedMaterial({color:0xabcdef,dashSize:4,gapSize:2});
  const obj=l.meta.uuid==='poly'?new THREE.Line(g,m):new THREE.LineSegments(g,m);
  obj.userData.lineType=l.meta.uuid==='poly'?'polyline':'straight';obj.computeLineDistances();maps.lines.set(l.meta.uuid,obj);
}
const main=maps.lines.get('main'),arrow=new THREE.Mesh(new THREE.ConeGeometry(1,2,12),new THREE.MeshBasicMaterial());
arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(1,0,0));arrow.position.set(99,0,0);main.add(arrow);
const authored=JSON.stringify({points,lines});
let labelState=null;
const camera=new THREE.PerspectiveCamera(45,1,.1,3000);camera.position.set(50,0,500);camera.lookAt(50,0,0);
const helper=createVisualHierarchy({THREE,maps,camera,canvas:{clientHeight:600},labels:{setReadingHierarchy(enabled,ids){labelState={enabled,ids:[...ids]};}},points,lines,quantities:[{element_ref:'quantity'}],enabled:true});
helper.frame();helper.adjust();
assert.equal(helper.getCount(),3);assert.deepEqual(labelState,{enabled:true,ids:['a','b']});
assert.equal(main.userData.readingWidthPx,2.1);assert.equal(main.material.visible,false);
assert.deepEqual([...main.geometry.getAttribute('position').array],[0,0,0,100,0,0]);
assert.equal(main.material.dashSize,4);
const tip=arrow.position.clone().add(new THREE.Vector3(0,arrow.scale.y,0).applyQuaternion(arrow.quaternion));
assert(tip.distanceTo(new THREE.Vector3(100,0,0))<1e-8);
for(const id of ['quantity','coordinates','poly','double'])assert.equal(maps.lines.get(id).material.visible,true);
const stroke=main.children.find(o=>o.userData.readingStroke);assert(stroke);helper.frame();
assert.equal(main.children.find(o=>o.userData.readingStroke),stroke,'unchanged frame reuses stroke');
maps.points.get('b').visible=false;helper.frame();assert.equal(main.material.visible,true);assert.equal(helper.getCount(),2);
maps.points.get('b').visible=true;helper.frame();assert.equal(helper.getCount(),3);
helper.setEnabled(false);assert.equal(helper.getCount(),0);assert.equal(main.material.visible,true);assert.deepEqual(arrow.position.toArray(),[99,0,0]);assert.deepEqual(arrow.scale.toArray(),[1,1,1]);
assert.equal(JSON.stringify({points,lines}),authored);
helper.setEnabled(true);helper.clear();assert.equal(helper.getCount(),0);assert.equal(main.material.visible,true);
console.log('[visual-hierarchy] UNIT PASS ranges, equal peers, quantity and unsupported fallback, arrows, immutable source, frame reuse and disposal');
if(process.argv.includes('--unit'))process.exit(0);

const cases=[['26120302',1],['26112201',135],['26111901',1],['26112101',0],['26121101',0]];
const server=await serveBuild();
try {
 await withBrowser(async({cmd,evaluate,events})=>{
  const errors=[];events.addEventListener('Runtime.exceptionThrown',e=>errors.push(e.detail.exceptionDetails.text));await cmd('Runtime.enable');
  for(const width of [390,1280]) {
   await cmd('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:860,deviceScaleFactor:width===390?2:1,mobile:width===390});
   await cmd('Emulation.setTouchEmulationEnabled',{enabled:width===390});
   for(const [id,frame] of cases) {
    const path='/_data/library/'+id+'/model.3dss.json';
    const raw=JSON.parse(await readFile(new URL('../../dist'+path,import.meta.url),'utf8'));
    await cmd('Page.navigate',{url:server.origin+'/preview-reconstruction/contract_viewer/reader.html?dbgHub=1&model='+encodeURIComponent(path)});
    await waitFor(()=>evaluate('window.viewerDiagnostics && window.viewerHub && viewerDiagnostics.snapshot().renderAvailable && !viewerDiagnostics.snapshot().loading'),'loaded '+id,60000);
    await evaluate('viewerDiagnostics.setFrame('+frame+')');
    await waitFor(()=>evaluate('viewerHub.getRenderDiagnostics().hierarchyLines>0'),'hierarchy lines '+id);
    const enhanced=await evaluate('viewerHub.getRenderDiagnostics()');
    assert.equal(enhanced.visualHierarchy,true);assert.equal(await evaluate('document.getElementById("reading-hierarchy").checked'),true);
    const cam=await evaluate('viewerDiagnostics.snapshot().camera');
    assert.deepEqual(await evaluate('viewerDiagnostics.rawSnapshot()'),raw);
    // Exercise the actual public control and its state (not a test-only renderer mutator).
    await evaluate('document.getElementById("reading-hierarchy").click()');
    await waitFor(()=>evaluate('viewerHub.getRenderDiagnostics().visualHierarchy===false && viewerHub.getRenderDiagnostics().hierarchyLines===0'),'original display');
    assert.deepEqual(await evaluate('viewerDiagnostics.snapshot().camera'),cam);
    assert.deepEqual(await evaluate('viewerDiagnostics.rawSnapshot()'),raw);
    await evaluate('document.getElementById("reading-hierarchy").click()');
    await waitFor(()=>evaluate('viewerHub.getRenderDiagnostics().visualHierarchy===true && viewerHub.getRenderDiagnostics().hierarchyLines>0'),'enhanced display');
    assert.deepEqual(await evaluate('viewerDiagnostics.snapshot().camera'),cam);
    await evaluate('viewerDiagnostics.setFilters({lines:false})');
    await waitFor(()=>evaluate('viewerHub.getRenderDiagnostics().hierarchyLines===0'),'hidden strokes released');
    await evaluate('viewerDiagnostics.setFilters({lines:true})');
    await waitFor(()=>evaluate('viewerHub.getRenderDiagnostics().hierarchyLines>0'),'strokes restored');
    await evaluate('viewerDiagnostics.cameraOrbit(.1,.05)');await evaluate('viewerDiagnostics.cameraZoom(-.2)');
    assert.deepEqual(await evaluate('viewerDiagnostics.rawSnapshot()'),raw);
    assert.equal(await evaluate('viewerDiagnostics.snapshot().renderAvailable'),true);
    assert.deepEqual(errors,[]);
    console.log('[visual-hierarchy] BROWSER PASS',id,width,enhanced.hierarchyLines,enhanced.labelVisible);
   }
  }
 });
}finally{await server.close();}
