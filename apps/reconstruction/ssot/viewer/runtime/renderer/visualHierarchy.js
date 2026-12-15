// Read-only presentation. Authored sizes are relative text scope, not a
// quantity, strength of relationship, or automatically inferred importance.
import { attachReadingWidth } from "./readingWidth.js";

export function hierarchyForSizes(sizes) {
  let top=0;
  for (const size of sizes.values()) top=Math.max(top,size);
  const largest=[...sizes].filter(([,size])=>size===top).map(([id])=>id);
  const flat=largest.length>=sizes.size*.5;
  const prominent=new Set(!flat && largest.length<=10 && largest.length<=sizes.size*.3 ? largest : []);
  return { prominent, width(a,b) {
    if (!sizes.has(a)||!sizes.has(b)||!(top>0)) return null;
    const ratio=Math.min(sizes.get(a),sizes.get(b))/top;
    return flat ? (ratio>=.99?1.15:.75) : ratio>=.99?2.10:ratio>=.49?1.15:.62;
  }};
}

export function createVisualHierarchy({THREE,maps,camera,canvas,labels,points,lines,quantities,enabled}) {
  const sizes=new Map();
  for (const point of points) {
    const text=point.appearance?.marker?.text;
    const size=text?.size;
    if (typeof size==="number" && Number.isFinite(size) && size>0 &&
        typeof text.content==="string" && text.content.trim()) sizes.set(point.meta?.uuid,size);
  }
  const quantityRefs=new Set(quantities?.map(q=>q.element_ref)??[]);
  const source=new Map(lines.map(line=>[line.meta?.uuid,line]));
  const strokes=new Map();
  let active=enabled, previous=null;
  const depthVector=new THREE.Vector3();
  function remove(id) {
    const h=strokes.get(id);
    if (!h) return;
    for(const ar of h.arrows){ar.obj.position.copy(ar.pos);ar.obj.scale.copy(ar.scale);}
    h.dispose();
    strokes.delete(id);
  }
  function clear() {
    for(const id of strokes.keys()) remove(id);
  }
  function frame() {
    const pointSizes=new Map([...sizes].filter(([id])=>maps.points.get(id)?.visible));
    const visibleLines=[...maps.lines].filter(([,obj])=>obj.visible);
    const signature=JSON.stringify([active,[...pointSizes.keys()],visibleLines.map(([id])=>id)]);
    if (signature===previous) return;
    previous=signature;
    const plan=hierarchyForSizes(pointSizes);
    labels.setReadingHierarchy(active,active?plan.prominent:new Set());
    const wanted=new Set();
    if(active) for (const [id,obj] of visibleLines) {
      const line=source.get(id),a=line?.appearance;
      if (!a || quantityRefs.has(id) || line.quantities || line.signification?.quantity ||
          !obj.isLineSegments || obj.userData.lineType!=="straight" ||
          obj.geometry.getAttribute("position")?.count!==2 ||
          !obj.material?.color || a.line_style==="double") continue;
      const width=plan.width(a.end_a?.ref,a.end_b?.ref);
      if(width===null) continue;
      const v=obj.geometry.getAttribute("position");
      const start=new THREE.Vector3().fromBufferAttribute(v,0),end=new THREE.Vector3().fromBufferAttribute(v,1);
      const len=start.distanceTo(end);
      if(!(len>0 && Number.isFinite(len))) continue;
      wanted.add(id);
      const existing=strokes.get(id);
      if(existing){if(existing.width!==width){existing.setWidth(width);existing.width=width;}continue;}
      const handle=attachReadingWidth(THREE,obj,width);
      const arrows=[];
      for(const arrow of obj.children) {
        if(arrow.geometry?.type!=="ConeGeometry" || a.arrow?.auto_orient===false) continue;
        const {radius,height}=arrow.geometry.parameters;
        const dir=new THREE.Vector3(0,1,0).applyQuaternion(arrow.quaternion).normalize();
        const tip=arrow.position.clone().addScaledVector(dir,height*arrow.scale.y*.5);
        const atA=tip.distanceTo(start)<tip.distanceTo(end);
        if(tip.distanceTo(atA?start:end)>1e-4) continue;
        arrows.push({obj:arrow,dir,tip,height,radius,pos:arrow.position.clone(),scale:arrow.scale.clone(),atA});
      }
      strokes.set(id,{...handle,arrows,len,width});
    }
    for(const id of strokes.keys()) if(!wanted.has(id)) remove(id);
  }
  function adjust() {
    if(!active || !strokes.size) return;
    const unit=camera.projectionMatrix.elements[5]*canvas.clientHeight/2;
    if(!(unit>0)) return;
    camera.updateMatrixWorld();
    for(const h of strokes.values()) {
      let sa=0,sb=0;
      for(const ar of h.arrows) {
        const depth=-depthVector.copy(ar.tip).applyMatrix4(camera.matrixWorldInverse).z;
        if(depth<=0)continue;
        const desired=h.width*.9*depth/(unit*ar.radius);
        // Same endpoint, orientation and shape; enlarge only when needed, with
        // independent bounds relative to segment length. Native size is a floor.
        const gain=Math.max(1,Math.min(h.len*.32/ar.height,desired));
        const radial=Math.max(1,Math.min(2*gain,h.len*.18/ar.radius,desired));
        ar.obj.scale.set(ar.scale.x*radial,ar.scale.y*gain,ar.scale.z*radial);
        ar.obj.position.copy(ar.tip).addScaledVector(ar.dir,-ar.height*ar.scale.y*gain*.5);
        if(gain>1||radial>1) {
          const trim=ar.height*ar.scale.y*gain*.65;
          if(ar.atA)sa=trim;else sb=trim;
        }
      }
      h.mesh.material.uniforms.trimStart.value=sa;
      h.mesh.material.uniforms.trimEnd.value=sb;
    }
  }
  return { frame,adjust,clear,setEnabled(value){active=value===true;frame();},
    getEnabled:()=>active, getCount:()=>strokes.size };
}
