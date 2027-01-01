// Display-only geometry. No schema, membership, semantic surfaces or coordinates are changed.
import { surfacePoint } from './renderConventions.js';
import { indexGroups } from './groups.js';

const axes = {xy:[0,1], xz:[0,2], yz:[1,2]};
const corners = app => [[0,0],[1,0],[1,1],[0,1]].map(uv=>surfacePoint(app,uv));
const same = (a,b) => Math.abs(a-b)<=1e-8;
const samePoint = (a,b) => a.every((v,i)=>same(v,b[i]));
const colorOf = app => typeof app?.color==='string' ? app.color.toLowerCase() : null;

// O must be the sole shared corner. The intervals on the common axis must
// extend in opposite directions. Only the non-shared-axis endpoints form A.
export function representativeJoin(a,b) {
  const aa=axes[a?.plane], ba=axes[b?.plane];
  if (!aa || !ba || a.plane===b.plane) return null;
  const ac=corners(a), bc=corners(b);
  if (ac.some(v=>!v)||bc.some(v=>!v)) return null;
  const contacts=ac.filter(p=>bc.some(q=>samePoint(p,q)));
  if (contacts.length!==1) return null;
  const o=contacts[0], shared=aa.find(i=>ba.includes(i));
  const uAxis=aa.find(i=>i!==shared), vAxis=ba.find(i=>i!==shared);
  const endpoint=(cs,axis)=>cs.find(p=>!same(p[axis],o[axis])&&p.every((v,i)=>i===axis||same(v,o[i])));
  const ae=endpoint(ac,shared), be=endpoint(bc,shared);
  if(!ae||!be||(ae[shared]-o[shared])*(be[shared]-o[shared])>=0) return null;
  const u=endpoint(ac,uAxis),v=endpoint(bc,vAxis);
  return u&&v ? [o,u,v] : null;
}

export function groupPresentation(doc) {
  const result={joins:[],labels:[],outlines:[]};
  if (!doc?.groups?.length) return result;
  let closure;
  try {closure=indexGroups(doc);} catch {return result;}
  const points=new Map((doc.points??[]).map(o=>[o.meta.uuid,o]));
  const surfaces=new Map((doc.surfaces??[]).map(o=>[o.meta.uuid,o]));
  const joins=new Map(), outlines=new Map(), anchorCounts=new Map();
  for (const group of doc.groups) {
    const members=[...closure.get(group.id)];
    const direct=(group.element_refs??[]).filter(id=>surfaces.has(id)).sort();
    const allFaces=members.filter(id=>surfaces.has(id));
    const colors=new Set(allFaces.map(id=>colorOf(surfaces.get(id).appearance)).filter(Boolean));
    // Group has no saved color. Use only an unambiguous authored surface color;
    // otherwise use a neutral group-name ink, not a rewrite of semantic colors.
    const color=colors.size===1?[...colors][0]:'#b7bfc9';
    for (const id of direct) {
      const app=surfaces.get(id).appearance, cs=corners(app);
      if(cs.some(v=>!v)) continue;
      if (!outlines.has(id)) outlines.set(id,{id,vertices:cs,color:colorOf(app)??color});
    }
    for(let i=0;i<direct.length;i++)for(let j=i+1;j<direct.length;j++){
      const ids=[direct[i],direct[j]], a=surfaces.get(ids[0]).appearance,b=surfaces.get(ids[1]).appearance;
      // Explicit direct membership at this level and same authored color are
      // the conservative display evidence; do not connect child closure automatically.
      const ink=colorOf(a);
      if(!ink||ink!==colorOf(b))continue;
      const vertices=representativeJoin(a,b);
      if(!vertices)continue;
      const key=ids.join('/');
      if(!joins.has(key))joins.set(key,{ids,vertices,color:ink,groups:[]});
      joins.get(key).groups.push(group.id);
    }
    const anchor=group.representative_ref??members.filter(id=>points.has(id)).sort()[0]??allFaces.sort()[0];
    const item=points.get(anchor)??surfaces.get(anchor);
    const position=item?.appearance?.position;
    if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite))continue;
    const marker=item.appearance.marker;
    const size=Math.max(1,Math.min(8,(Number(marker?.text?.size)||8)/2));
    const clearance=marker?.primitive==="box" ? Math.abs(Number(marker.size?.[2])||0)/2 : marker?.primitive==="none" ? 0 : Math.max(Number(marker?.radius)||0,(Number(marker?.height)||0)/2);
    const rank=anchorCounts.get(anchor)??0;
    anchorCounts.set(anchor,rank+1);
    result.labels.push({id:group.id,anchor,members,label:group.label,color,size,rank,clearance,position:[...position]});
  }
  result.joins=[...joins.values()];result.outlines=[...outlines.values()];
  return result;
}

// Independent non-pickable layer, excluded from camera bounds and UUID indexes.
export function createGroupPresentationLayer(THREE,scene,{outlines=true}={}) {
  const root=new THREE.Group(); root.name='group-presentation';scene.add(root);
  let entries=[];
  const clear=()=>{
    for(const {object} of entries){root.remove(object);object.geometry.dispose();object.material.map?.dispose();object.material.dispose();}
    entries=[];
  };
  const add=(object,spec,type)=>{object.raycast=()=>{};root.add(object);entries.push({object,spec,type});};
  function rebuild(doc){
    clear();
    const plan=groupPresentation(doc);
    for(const spec of plan.joins){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(spec.vertices.flat(),3));
      add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:spec.color,side:THREE.DoubleSide,transparent:true,opacity:.18,depthWrite:false})),spec,'join');
    }
    for(const spec of outlines?plan.outlines:[]){
      const geometry=new THREE.BufferGeometry().setFromPoints(spec.vertices.map(p=>new THREE.Vector3(...p)));
      add(new THREE.LineLoop(geometry,new THREE.LineBasicMaterial({color:spec.color,transparent:true,opacity:.65,depthWrite:false})),spec,'outline');
    }
    for(const spec of plan.labels){
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
      if(!ctx)continue;
      ctx.font='48px sans-serif';
      canvas.width=Math.min(2048,Math.ceil(ctx.measureText(spec.label).width)+16);canvas.height=64;
      ctx.font='48px sans-serif';ctx.fillStyle=spec.color;ctx.textBaseline='middle';
      ctx.fillText(spec.label,8,32,canvas.width-16);
      const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(spec.size*canvas.width/64,spec.size),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1,0,0),new THREE.Vector3(0,0,1),new THREE.Vector3(0,1,0)));
      mesh.position.set(...spec.position);mesh.position.z-=spec.clearance+spec.size*(1.0+spec.rank*1.2);
      mesh.renderOrder=2;
      add(mesh,spec,'label');
    }
  }
  function updateVisibility(visible){
    const coincident=new Map();
    for(const entry of entries){
      const {object,spec,type}=entry;
      object.visible=type==='join'?spec.ids.every(visible):type==='outline'?visible(spec.id):visible(spec.anchor)&&spec.members.some(visible);
      if(type!=='join'||!object.visible)continue;
      const key=spec.vertices.map(p=>p.join(',')).sort().join('/');
      if(!coincident.has(key))coincident.set(key,[]);
      coincident.get(key).push(entry);
    }
    for(const items of coincident.values()){
      // Do not overpaint identical supplementary regions with multiple colors.
      // Different inks remain inspectable in existing single-group scope.
      const colors=new Set(items.map(e=>e.spec.color));
      if(colors.size>1)for(const e of items)e.object.visible=false;
      else for(const e of items.slice(1))e.object.visible=false;
    }
  }
  function forEachMaterial(track){
    for(const {object,spec,type} of entries) track(type==='join'?spec.ids:type==='outline'?[spec.id]:spec.members,object);
  }
  function snapshot(){return entries.map(({object,spec,type})=>({type,...spec,visible:object.visible,worldPosition:object.position.toArray(),renderedVertices:type==='join'?Array.from(object.geometry.attributes.position.array):undefined,worldQuaternion:object.quaternion.toArray()}));}
  return {rebuild,clear,updateVisibility,snapshot,forEachMaterial,dispose(){clear();root.removeFromParent();}};
}
