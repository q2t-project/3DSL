import { surfacePoint } from './renderConventions.js';
const ends=['end_a','end_b']
const uid=o=>o.meta.uuid
const ok=(test,reason)=>{if(!test)throw Error(reason)}
const endpoint=e=>e.ref??e.surface_ref
export function indexGroups(scene){
 const gs=new Map(), objects=new Map(),points=new Set(),cs=new Set(),used=new Set(),memo=new Map(),path=new Set()
 for(const k of ['points','lines','surfaces','aux','comparisons','coordinate_contexts','quantities']){
  for(const o of scene[k]||[]){
   const id=o.meta?.uuid??o.id
   ok(id&&!used.has(id),'object ID');used.add(id)
   if(o.meta)objects.set(id,o)
   if(k==='points')points.add(id)
   if(k==='comparisons')cs.add(id)
  }
 }
 for(const g of scene.groups||[]){
  ok(g.id&&!used.has(g.id)&&g.label?.trim(),'group ID / label')
  used.add(g.id);gs.set(g.id,g)
 }
 function expand(id){
  if(memo.has(id))return memo.get(id)
  ok(gs.has(id)&&!path.has(id),'cycle / child')
  path.add(id)
  const g=gs.get(id),direct=g.element_refs??[],kids=g.group_refs??[],a=new Set(direct)
  ok(a.size===direct.length&&new Set(kids).size===kids.length,'duplicate')
  ok(direct.length+kids.length>=2,'single member')
  for(const child of kids)for(const e of expand(child))a.add(e)
  ok(a.size>=2,'small closure')
  for(const e of a){
   ok(objects.has(e),'member')
   const app=objects.get(e).appearance
   for(const k of ends)if(app?.[k])ok(a.has(endpoint(app[k])),'open edge')
  }
  if('representative_ref' in g)ok(points.has(g.representative_ref)&&a.has(g.representative_ref),'representative')
  if('comparison_ref' in g)ok(cs.has(g.comparison_ref),'comparison')
  memo.set(id,a);path.delete(id);return a
 }
 for(const [id,g] of gs){ok(!('whole_bindings' in g),'old whole_bindings');expand(id)}
 for(const line of scene.lines||[]){
  const m=line.signification?.group_ends
  if(m===undefined)continue
  ok(m&&Object.keys(m).length>0,'empty binding')
  for(const [side,b] of Object.entries(m)){
   ok(ends.includes(side)&&b?.basis?.trim()&&memo.has(b.group_ref),'binding')
   const g=memo.get(b.group_ref),port=line.appearance[side]?.ref
   const other=line.appearance[ends.find(k=>k!==side)]?.ref
   ok(points.has(port)&&points.has(other)&&g.has(port)&&!g.has(other),'boundary')
  }
 }
 for(const c of scene.comparisons||[]){
  if(!('subject_group_ref' in c))continue
  const m=memo.get(c.subject_group_ref)
  ok(m&&gs.get(c.subject_group_ref).comparison_ref!==c.id,'comparison subject or double authority')
  ok(c.cases.every(x=>x.element_refs.some(i=>m.has(i))),'case unrelated to subject')
 }
 return memo
}
export const uri='https://3dsl.jp/schemas/release/v2.1.0/3DSS.schema.json#v2.1.0'
export function usesG2(s){
 return !!((Array.isArray(s?.comparisons)&&s.comparisons.some(c=>c?.subject_group_ref!==undefined)) || s?.groups || s?.axis_rules || s?.document_meta?.schema_uri===uri||s?.document_meta?.schema_uri?.startsWith?.('https://example.invalid/g2/') ||
  (Array.isArray(s?.lines)&&s.lines.some(l=>l?.signification?.group_ends!==undefined)) ||
  (Array.isArray(s?.quantities)&&s.quantities.some(q=>q?.projection!==undefined)))
}
export function resolveEnd(scene,lineId,end){
 indexGroups(scene)
 const l=scene.lines.find(x=>uid(x)===lineId)
 ok(l&&ends.includes(end),'endpoint')
 const b=l.signification?.group_ends?.[end]
 return {geometry:l.appearance[end],subject:b?{group:b.group_ref}:{element:endpoint(l.appearance[end])??null},basis:b?.basis??null}
}
export function migrate02(old){
 ok(old.document_meta.schema_uri==='https://example.invalid/g2/0.2/schema.json#groupStudy','expected 0.2')
 const s=structuredClone(old)
 for(const g of s.groups||[]){
  for(const b of g.whole_bindings||[]){
   const l=s.lines.find(e=>uid(e)===b.line_ref);ok(l&&ends.includes(b.end),'line')
   const a=(l.signification??={}).group_ends??={}
   ok(!a[b.end],'double binding')
   a[b.end]={group_ref:g.id,basis:b.basis}
  }
  delete g.whole_bindings
 }
 s.document_meta.schema_uri=uri;validateG2(s);return s
}
const dims='xyz'
const indexed=(a,k)=>new Map((a||[]).map(o=>[k(o),o]))
const positions=s=>indexed(s.points,uid)
const scope=r=>r.context_ref||r.comparison_ref||'document'
const key=r=>scope(r)+'/'+r.axis
const pair=(a,b)=>[a,b].sort().join('/')
const coord=(v,d)=>v[dims.indexOf(d.at(-1))]
const origin='@origin'
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-9
// Equality constraints are transitive inside one scope only. The reasons are not.
export function axisIndex(s){
 const points=positions(s),ctx=indexed(s.coordinate_contexts,c=>c.id),cmp=indexed(s.comparisons,c=>c.id)
 const families=new Map(),derived=new Map()
 for(const r of s.axis_rules||[]){
  const c=ctx.get(r.context_ref),q=cmp.get(r.comparison_ref),a=r.point_refs
  ok(r.axis?.length===1&&dims.includes(r.axis)&&r.basis?.trim()&&a.length>0&&new Set(a).size===a.length,'rule')
  ok(!(r.context_ref&&r.comparison_ref),'ambiguous scope')
  if(r.context_ref)ok(c?.axes.some(ax=>ax.direction.slice(-1)===r.axis)&&a.every(i=>c.element_refs.includes(i)),'context')
  else if(r.comparison_ref)ok(q&&a.every(i=>q.cases.some(x=>x.element_refs.includes(i))),'comparison scope')
  else ok(!ctx.size,'scope required')
  ok(a.every(i=>points.has(i)),'missing point')
  ok(!r.origin||(c&&r.kind==='align'),'origin')
  const k=key(r)
  if(!families.has(k)){
   const parent=new Map()
   function find(i){
    if(!parent.has(i))parent.set(i,i)
    let p=i
    while(parent.get(p)!==p)p=parent.get(p)
    parent.set(i,p);return p
   }
   families.set(k,{find,unite:(i,j)=>parent.set(find(i),find(j)),unset:new Set,defined:new Set,free:new Map})
  }
  const f=families.get(k)
  if(r.kind==='unset'){a.forEach(i=>f.unset.add(i));continue}
  a.forEach(i=>f.defined.add(i))
  if(r.kind==='align'){
   ok(a.length>=2||r.origin,'short align')
   for(const e of a)f.unite(a[0],e)
   if(r.origin)f.unite(origin,a[0])
  }else{
   ok(r.kind==='independent'&&a.length===2,'independence is pairwise')
   f.free.set(pair(...a),a)
  }
 }
 for(const f of families.values()){
  for(const i of f.defined)ok(!f.unset.has(i),'unset conflict')
  for(const [a,b] of f.free.values())ok(f.find(a)!==f.find(b),'contradictory coincidence')
 }
 for(const q of s.quantities||[]){
  const p=q.projection;if(!p)continue
  const c=ctx.get(q.context_ref)
  ok(c&&points.has(q.element_ref)&&p&&(p.value_axis||p.basis_anchor),'projection')
  function add(d,expected){
   const j=dims.indexOf(d.at(-1)),k=q.element_ref+'/'+dims[j]
   ok(Number.isFinite(expected)&&j>=0&&!derived.has(k),'duplicate or invalid projection')
   ok(!families.get(c.id+'/'+dims[j])?.unset.has(q.element_ref),'unset projection')
   derived.set(k,{q,expected,j})
  }
  if(p.value_axis){
   const ax=c.axes.find(a=>a.direction===p.value_axis)
   ok(q.status==='recorded'&&Number.isFinite(q.value)&&ax?.kind==='measure'&&ax.unit===q.unit,'unit / value')
   add(ax.direction,coord(c.origin,ax.direction)+(ax.direction[0]==='-'?-1:1)*(q.value-ax.value_at_origin)*ax.coordinate_units_per_unit)
  }
  if(p.basis_anchor){
   const b=q.basis
   ok((b.kind==='interval'?['start','end']:['instant','event'].includes(b.kind)?['at']:[]).includes(p.basis_anchor)&&
    c.axes.some(a=>a.direction===b.axis&&a.kind==='measure'),'anchor')
   add(b.axis,(b.axis[0]==='-'?-1:1)*b[p.basis_anchor])
  }
 }
 function status(scopeId,axis,a,b){
  const f=families.get(scopeId+'/'+axis)
  if(f?.unset.has(a)||f?.unset.has(b))return 'unset'
  if(f&&f.find(a)===f.find(b))return 'align'
  if(f?.free.has(pair(a,b)))return 'independent'
  return 'unknown'
 }
 return {status,derived,ctx,points}
}
export function violations(s,ix,after){
 const v=[]
 for(const r of s.axis_rules||[]){
  if(r.kind!=='align')continue
  const value=r.origin?coord(ix.ctx.get(r.context_ref).origin,r.axis):coord(after.get(r.point_refs[0]),r.axis)
  if(r.point_refs.some(e=>coord(after.get(e),r.axis)!==value))v.push({code:r.origin?'origin':'alignment',rule:r})
 }
 for(const {q,expected,j} of ix.derived.values()){
  const actual=after.get(q.element_ref)[j]
  if(!close(expected,actual))v.push({code:'projection',id:q.id,expected,actual,axis:dims[j]})
 }
 return v
}
// Shared physical endpoint resolution; membership never follows coordinates.
export function endpointPosition(scene,end,positions){
 if(end?.ref)return positions.get(end.ref);
 if(end?.coord)return end.coord;
 if(end?.surface_ref){
  const surface=scene.surfaces?.find(o=>uid(o)===end.surface_ref);
  if(surface)return surfacePoint({...surface.appearance,position:positions.get(end.surface_ref)||surface.appearance.position},end.uv);
 }
 return null;
}
export function geometryPositions(scene){
 return new Map([...scene.points||[],...scene.surfaces||[],...scene.aux||[]].map(o=>[uid(o),o.appearance?.position||[0,0,0]]));
}
const posMap=ix=>new Map([...ix.points].map(([i,p])=>[i,p.appearance.position]))
export function validateG2(s){
 ok(s.document_meta?.schema_uri===uri,'v2.1.0 URI required')
 const groups=indexGroups(s),ix=axisIndex(s),v=violations(s,ix,posMap(ix))
 ok(!v.length,'constraint '+v[0]?.code)
 return {groups,ix}
}
export function plan(s,ids,delta){
 const {groups,ix}=validateG2(s),before=geometryPositions(s),after=new Map(before)
 ok(ids.length&&ids.every(i=>groups.has(i))&&delta.length===3&&delta.every(Number.isFinite)&&delta.some(Boolean),'move')
 const members=new Set(ids.flatMap(i=>[...groups.get(i)])),moved=new Set([...members].filter(i=>before.has(i)))
 const affected=[...groups].filter(([i,a])=>!ids.includes(i)&&[...a].some(e=>moved.has(e))).map(([i])=>i)
 for(const id of moved)after.set(id,before.get(id).map((x,j)=>x+delta[j]))
 const errors=violations(s,ix,after),review=[],free=[]
 if(!moved.size)errors.push({code:'unsupported'})
 // Planes and ordinary XY plates have an explicit world translation. A HUD,
 // extension or unrendered module cannot be certified as a world-space move.
 for(const o of s.aux||[])if(moved.has(uid(o))){
  const m=o.appearance?.module;
  if(!m||Object.keys(m).length!==1||m.plate?.plane!=='xy')errors.push({code:'unsupported',i:uid(o)});
 }
 for(const o of [...s.surfaces||[],...s.aux||[]])if(moved.has(uid(o)))review.push({code:'geometry-only',i:uid(o)});
 for(const l of s.lines||[]){
  const [a,b]=ends.map(k=>l.appearance[k]);
  if(!moved.has(endpoint(a))&&!moved.has(endpoint(b)))continue;
  const signs=m=>{const x=endpointPosition(s,a,m),y=endpointPosition(s,b,m);return x&&y?x.map((v,j)=>Math.sign(y[j]-v)):null};
  const diff=signs(after);
  if(!diff||!signs(before)){errors.push({code:'unsupported',line:uid(l)});continue}
  if(diff.filter(Boolean).length!==1||l.appearance.line_type!=='straight')errors.push({code:'axis',line:uid(l)})
  else if(String(diff)!==String(signs(before)))errors.push({code:'reversal',line:uid(l)})
 }
 const covered=new Set()
 // Test every declared relation, including comparisons spanning separate contexts.
 for(const c of ix.ctx.values()){
  const elems=c.element_refs.filter(e=>ix.points.has(e))
  for(const ax of c.axes){
   const axis=ax.direction.at(-1),j=dims.indexOf(axis)
   if(!delta[j])continue
   for(const i of elems.filter(e=>moved.has(e))){
    covered.add(i+'/'+axis)
    const p=before.get(i)[j],n=after.get(i)[j]
    if(ax.kind!=='order'){
     if(!ix.derived.has(i+'/'+axis))review.push({code:'unmapped-axis',i,axis,scope:c.id})
     continue
    }
    for(const k of [origin,...elems.filter(e=>!moved.has(e))]){
     const x=k===origin?c.origin[j]:before.get(k)[j]
     const a=Math.sign(p-x),b=Math.sign(n-x)
     if(a===b)continue
     const status=ix.status(c.id,axis,i,k)
     const event={i,k,scope:c.id,axis,status,code:a*b<0?'order':'tie'}
     if(a*b<0)errors.push(event)
     else if(status==='independent')free.push(event)
     else if(status!=='align')review.push(event)
    }
   }
  }
 }
 for(const i of moved)if(ix.points.has(i))delta.forEach((v,j)=>{
  if(v&&!covered.has(i+'/'+dims[j])&&!ix.derived.has(i+'/'+dims[j]))review.push({code:'no-axis',i,axis:dims[j]})
 })
 return {errors,review,free,affected,moved:[...moved],status:errors.length?'blocked':review.length||affected.length?'review':'preview'}
}
