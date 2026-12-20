import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Ajv from '../../../reconstruction/ssot/vendor/ajv/dist/ajv.js';
import { validateSceneReferences } from '../../../reconstruction/ssot/shared/sceneReferences.js';
import { indexGroups, uri } from '../../../reconstruction/ssot/shared/groups.js';
import { previewGroupEdit,commitGroupEdit } from '../../../reconstruction/ssot/modeler_app/runtime/groupAuthoring.js';
import { previewMove, commitMove } from '../../../reconstruction/ssot/modeler_app/runtime/groupMove.js';
import { createFoldEvidence } from '../../../reconstruction/ssot/shared/foldEvidence.js';
const root=new URL('../../../reconstruction/ssot/',import.meta.url);
const file=(p)=>readFile(new URL(p,root),'utf8');
const old=await file('schemas/3DSS.schema.json');
const latest=await file('shared/3DSS.v2.1.0.schema.json');
assert.equal(latest,await readFile(new URL('../../../../packages/schemas/3DSS.schema.json',import.meta.url),'utf8'));
assert.equal(latest,await readFile(new URL('../../../../packages/schemas/release/v2.1.0/3DSS.schema.json',import.meta.url),'utf8'));
assert.equal(JSON.parse(latest).$defs.validator.schema_uri.const,uri);
globalThis.Ajv=Ajv;
const viewer=await import('../../../reconstruction/ssot/viewer/runtime/core/validator.js');
const {createCoreControllers}=await import('../../../reconstruction/ssot/modeler_app/runtime/core/coreControllers.js');
const previousFetch=globalThis.fetch;
globalThis.fetch=async url=>new Response(String(url).endsWith('fold-catalog.json')?await file('shared/fold-catalog.json'):String(url).endsWith('group-example-evidence.json')?await file('shared/group-example-evidence.json'):old);
try{
 viewer.init(JSON.parse(old));
 const core=createCoreControllers({emit(){}});
 await core.validator.ensureInitialized();
 const scene=JSON.parse(await file('models/group-example.3dss.json'));
 assert(viewer.validate3DSS(scene));
 assert(core.validator.validate(scene));
 assert.deepEqual(validateSceneReferences(scene),[]);
 const copy=structuredClone(scene);
 for(const change of [
  s=>s.groups[0].group_refs=[s.groups[0].id],
  s=>s.groups[0].element_refs.push(s.groups[0].element_refs[0]),
  s=>s.groups[0].representative_ref=s.points[0].meta.uuid,
  s=>s.groups[0].element_refs.pop()&&s.groups[0].element_refs.pop(),
  s=>s.groups[0].element_refs.push('32549bf3-459a-441f-b1db-7cb8e65a0821'),
  s=>s.document_meta.schema_uri=JSON.parse(old).$defs.validator.schema_uri.const,
  s=>s.groups[0].label=' ',
 ]){
  const bad=structuredClone(scene);change(bad);
  assert(!viewer.validate3DSS(bad));assert(!core.validator.validate(bad));
 }
 core.document.set(scene,{dirty:false});
 const id='b1000000-1111-4111-8111-111111111111';
 const op={kind:'create',id,label:'試験群',element_refs:scene.groups[0].element_refs.slice(0,2)};
 const p=previewGroupEdit(core,op);commitGroupEdit(core,op,p.token);
 assert.equal(indexGroups(core.document.get()).get(id).size,2);
 assert.deepEqual(core.document.get().points,copy.points);
 assert.deepEqual(core.document.get().lines,copy.lines);
 assert.throws(()=>previewGroupEdit(core,{kind:'dissolve',id:scene.groups[0].id}));
 core.edit.undo();assert.deepEqual(core.document.get(),copy);
 core.edit.redo();assert(core.document.get().groups.some(g=>g.id===id));
 // Explicit whole predicate binding changes meaning, never physical endpoints.
 core.document.set(copy,{dirty:false});
 const line=copy.lines[0], group=copy.groups[0];
 const binding={kind:'bind-end',line_ref:line.meta.uuid,end:'end_b',group_ref:group.id,basis:'受賞者は合唱団全体であると記録'};
 const pb=previewGroupEdit(core,binding);commitGroupEdit(core,binding,pb.token);
 assert.deepEqual(core.document.get().lines[0].appearance,line.appearance);
 assert.equal(core.document.get().lines[0].signification.group_ends.end_b.basis,binding.basis);
 assert.throws(()=>previewGroupEdit(core,{...binding,end:'end_a'}));
 assert.throws(()=>previewGroupEdit(core,{...binding,basis:''}));
 core.edit.undo();assert.deepEqual(core.document.get(),copy);
 // Surface translation and an incident line: a transverse move must fail,
 // while an axial translation is allowed, with the unchanged UV reference.
 const geometry=structuredClone(copy),surfaceId='b2000000-1111-4111-8111-111111111111';
 geometry.surfaces=[{meta:{uuid:surfaceId},signification:{name:'検証面'},appearance:{plane:'xz',position:[0,0,0],size:[20,20]}}];
 geometry.groups[0].element_refs.push(surfaceId);
 geometry.lines[0].appearance.end_b={surface_ref:surfaceId,uv:[0.5,0.5]};
 delete geometry.lines[0].signification.group_ends;
 assert(core.validator.validate(geometry));core.document.set(geometry,{dirty:false});
 const groupId=geometry.groups[0].id;
 assert.equal(previewMove(core,[groupId],[1,0,0]).status,'blocked');
 const move=previewMove(core,[groupId],[0,1,0]);assert.notEqual(move.status,'blocked');
 commitMove(core,[groupId],[0,1,0],{},move.token,true);
 assert.deepEqual(core.document.get().surfaces[0].appearance.position,[0,1,0]);
 assert.deepEqual(core.document.get().lines[0].appearance.end_b,geometry.lines[0].appearance.end_b);
 core.edit.undo();assert.deepEqual(core.document.get(),geometry);
 const plateId='b3000000-1111-4111-8111-111111111111';
 const plate=structuredClone(geometry);plate.aux.push({meta:{uuid:plateId},appearance:{position:[0,0,0],module:{plate:{plane:'xy',position:[0,0,0],size:[5,5]}}}});plate.groups[0].element_refs.push(plateId);
 assert(core.validator.validate(plate));core.document.set(plate,{dirty:false});
 const plateMove=previewMove(core,[groupId],[0,1,0]);assert.notEqual(plateMove.status,'blocked');
 commitMove(core,[groupId],[0,1,0],{},plateMove.token,true);assert.deepEqual(core.document.get().aux.at(-1).appearance.position,[0,1,0]);

 const e=createFoldEvidence(new URL('https://example.test/shared/fold-catalog.json'));
 const model={scene:copy};await e.prepare(model);
 const projection=e.projection(model,copy.groups[0].id,0);
 assert(projection&&projection.projection.visible.size===3);
 assert.equal(e.projection(model,copy.groups[0].id,1),null);
 model.scene=structuredClone(copy);model.scene.groups[0].label+='変更';
 await e.prepare(model);assert.equal(e.projection(model,copy.groups[0].id,0),null);
 const structural=createFoldEvidence(new URL('https://example.test/shared/fold-catalog.json'),{structural:true});
 await structural.prepare(model);
 const fallback=structural.projection(model,copy.groups[0].id,0);
 assert.equal(fallback.answer.mode,'structure-only');
 assert.deepEqual(fallback.answer.records.find(r=>r.uuid===copy.lines[0].meta.uuid).record,copy.lines[0]);
 assert(fallback.projection.visible.has(copy.lines[0].meta.uuid));
 assert(fallback.projection.visible.has(copy.points[1].meta.uuid));
 assert.equal(fallback.projection.visible.size,3);
 assert.equal(structural.projection(model,copy.groups[0].id,1),null);
 console.log('group-contract: v2.1.0 shared schema, seven invalids, core edit/undo/redo, whole predicate, surface move, fold certificate and fail closed PASS');
}finally{globalThis.fetch=previousFetch}
