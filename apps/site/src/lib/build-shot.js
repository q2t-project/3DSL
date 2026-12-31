// Build only. Resolve both the close crop and its context from the live frame.
export function buildShot(shot, source, idx) {
  const {focus,detail,lights,scale,origin,...meta}=shot;
  const visible=({appearance:a})=>a.visible!==false && (!a.frames?.length || a.frames.includes(shot.f));
  const points=source.points.filter(visible);
  const index=new Map(points.map((p,i)=>[p.meta.uuid,i]));
  const order=[...focus.map(([id])=>id),...detail];
  const local=new Map(order.map((id,i)=>[id,i]));
  if(local.size!==order.length || order.some(id=>!index.has(id))) throw Error('Review crop '+shot.id);
  const center=points[index.get(order[0])].appearance.position;
  const cloud=points.map(p=>p.appearance.position.map((x,i)=>Number(((x-center[i])*scale+origin[i]).toFixed(3))));
  const color=c=>/^#[a-f0-9]{6}$/i.test(c)?c:'#b7cbda';
  const nodes=order.map((id,i)=>{
    const n=index.get(id), marker=points[n].appearance.marker;
    const [,label,size]=focus[i]??[id,'',0];
    return [cloud[n],label,size,color(marker.text?.color??marker.common?.color),
      Math.abs(marker.text?.pose?.front?.[0])===1?1:0,marker.primitive,i<focus.length];
  });
  const edges=[],net=[],byId=new Map();
  for(const line of source.lines.filter(visible)){
    const a=line.appearance, sense=line.signification.sense;
    let u=a.end_a.ref,v=a.end_b.ref;
    if(sense==='b_to_a') [u,v]=[v,u];
    if(!index.has(u)||!index.has(v)) continue;
    const c=color(a.color);
    net.push([index.get(u),index.get(v),c]);
    if(!local.has(u)||!local.has(v)) continue;
    const i=local.get(u),j=local.get(v);
    const directed=sense==='a_to_b'||sense==='b_to_a';
    if(directed) byId.set(line.meta.uuid,edges.length);
    edges.push([i,j,c,a.line_style,i<focus.length && j<focus.length,directed]);
  }
  const links=lights.map(id=>byId.get(id));
  if(!links.length||links.includes(undefined)) throw Error('Review light cues '+shot.id);
  return {...meta,idx,cloud,nodes,edges,net,links};
}
