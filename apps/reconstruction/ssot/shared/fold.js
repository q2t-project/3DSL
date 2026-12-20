// Pure view projection. UUIDs are source IDs. No coordinate or document writes.
import {indexGroups} from './groups.js'
const uid=x=>x.meta.uuid
const end=e=>e?.ref??e?.surface_ref
export function topology(s,bindings=[]){
 const closure=indexGroups(s),groups=new Map(s.groups.map(g=>[g.id,g]))
 const children=new Set(s.groups.flatMap(g=>g.group_refs||[]))
 const roots=[...groups.keys()].filter(i=>!children.has(i))
 const points=new Map(s.points.map(p=>[uid(p),p]))
 const objects=new Map(['points','lines','surfaces','aux'].flatMap(k=>(s[k]||[]).map(o=>[uid(o),o])))
 const lines=new Map(s.lines.map(l=>[uid(l),[end(l.appearance.end_a),end(l.appearance.end_b)]]))
 const links=new Map(bindings.map(b=>[b.id,[b.from,b.to]]))
 if(links.size!==bindings.length||bindings.some(b=>!b.id||!b.witness?.trim()||!points.has(b.from)||!points.has(b.to)))throw Error('binding')
 for(const pair of lines.values())for(const e of pair)if(e&&!objects.has(e))throw Error('dangling endpoint')
 const parts=new Map()
 for(const [id,m] of closure){
  const nodes=[...m].filter(e=>objects.has(e)&&!lines.has(e)),inside=[],outside=[],cross=[],within=[]
  for(const [table,inner,boundary] of [[lines,inside,outside],[links,within,cross]]){
   for(const [k,ab] of table){
    const n=ab.filter(e=>m.has(e)).length
    if(n===2)inner.push(k)
    if(n===1)boundary.push(k)
   }
  }
  const boundary=new Set([...outside.flatMap(k=>lines.get(k)),...cross.flatMap(k=>links.get(k))].filter(k=>m.has(k)))
  parts.set(id,{nodes,inside,outside,cross,within,boundary})
 }
 return {s,groups,closure,roots,points,objects,lines,links,parts}
}
export function localScope(t,id){
 const p=t.parts.get(id)
 return new Set([...t.closure.get(id),...p.inside,...p.outside,...p.outside.flatMap(k=>t.lines.get(k)).filter(Boolean)])
}
// certificate is supplied ONLY by a validated, question-specific reader.
// Missing proof means no suppression. Hard masks are distinct from soft focus.
export function project(t,{closed=[],certificate,selected=[],trace=[],traceBindings=[],
 scope=null,frame=null,filter=null,hidden=new Set(),locked=new Set()}={}){
 const {s,roots,closure,objects,lines,groups,parts,links}=t
 const folds=new Set(closed),cut=new Set(),open=new Set(),protect=new Map(),eligible=new Set(),blocked=new Map()
 for(const id of folds)if(!groups.has(id))throw Error('unknown group')
 const pin=(i,why)=>{if(i){if(!protect.has(i))protect.set(i,new Set());protect.get(i).add(why)}}
 function walk(i){
  if(open.has(i)||cut.has(i))return
  if(folds.has(i)){cut.add(i);return}
  open.add(i)
  const g=groups.get(i)
  for(const e of g.element_refs||[])pin(e,'open:'+i)
  for(const c of g.group_refs||[])walk(c)
 }
 roots.forEach(walk)
 for(const [i,o] of objects){
  const f=o.appearance?.frames
  const reason=hidden.has(i)?'hidden':frame!=null&&f?.length&&!f.includes(frame)?'frame':scope&&!scope.has(i)?'scope':filter&&!filter.has(i)?'filter':null
  if(reason)blocked.set(i,reason)
  else eligible.add(i)
 }
 for(const [l,pair] of lines)if(eligible.has(l)&&pair.some(e=>e&&!eligible.has(e))){
   blocked.set(l,'endpoint');eligible.delete(l)
 }
 const masks=new Map(),summaries=new Map(),unavailable=new Set()
 // A non-drawn witness may refer outside the local drawing. Hard masks still apply.
 const restricted=i=>hidden.has(i)||(filter&&!filter.has(i))||(frame!=null&&objects.get(i)?.appearance?.frames?.length&&!objects.get(i).appearance.frames.includes(frame))
 const incomplete=new Set()
 for(const [i,p] of parts){
  const req=[...closure.get(i),...p.inside,...p.outside]
  if(req.some(e=>!eligible.has(e))||[...p.cross,...p.within].flatMap(k=>links.get(k)).some(restricted))incomplete.add(i)
 }
 for(const i of cut){
  const p=parts.get(i),all=[...p.nodes,...p.inside]
  for(const e of p.boundary)pin(e,'boundary:'+i)
  for(const e of p.outside)pin(e,'crossing:'+i)
  // All supporting members and internal facts must be in scope before showing a group answer.
  const c=certificate?.get(i)
  if(!c||c.question!=='structure'||incomplete.has(i)){
    for(const e of all)pin(e,'unproven:'+i)
    unavailable.add(i);continue
  }
  summaries.set(i,c.answer)
  for(const e of all){
    if(c.omit.has(e))masks.set(e,i)
    else pin(e,'uncovered:'+i)
  }
 }
 for(const e of selected)pin(e,'selection')
 for(const e of trace)pin(e,'trace')
 for(const k of traceBindings){
  if(!links.has(k))throw Error('unknown witness')
  for(const e of links.get(k))pin(e,'record:'+k)
 }
 // A relation about the whole remains explicit even if its ports are inside an ancestor.
 for(const l of s.lines)if(l.signification?.group_ends)pin(uid(l),'whole')
 for(const [e,pair] of lines)if(!masks.has(e)||protect.has(e))for(const b of pair)pin(b,'endpoint:'+e)
 const omitted=new Set([...masks.keys()].filter(k=>!protect.has(k)&&eligible.has(k)))
 const visible=new Set([...eligible].filter(k=>!omitted.has(k)))
 const requested=new Set([...trace,...selected,...traceBindings.flatMap(k=>links.get(k))])
 const pending=[...requested].filter(i=>!visible.has(i))
 const readOnly=new Set([...visible].filter(i=>locked.has(i)))
 return {visible,incomplete,eligible,blocked,cut,open,protect,omitted,summaries,unavailable,pending,readOnly}
}
