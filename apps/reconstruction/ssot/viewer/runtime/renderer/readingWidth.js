// Screen-space reading width for a fixed, two-endpoint Viewer line.
// The Viewer still owns the original LineSegments, picking, styles and arrows.
const vertexShader = /* glsl */`
uniform vec3 startPoint;
uniform vec3 endPoint;
uniform vec4 viewportPx;
uniform float widthPx;
attribute vec2 corner;
varying vec2 originPx;
varying vec2 normalPx;
varying float arcLength;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  vec4 a = projectionMatrix * modelViewMatrix * vec4(startPoint,1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(endPoint,1.0);
  // Trim at the near plane before division. Preserve the original dash phase.
  float da=a.z+a.w, db=b.z+b.w;
  if (max(da, db) < 0.0) {gl_Position=vec4(2.,2.,2.,1.);return;}
  float ta = da < 0.0 ? da/(da-db) : 0.0;
  float tb = db < 0.0 ? da/(da-db) : 1.0;
  vec4 frontA=mix(a,b,ta), frontB=mix(a,b,tb);
  vec2 delta=(frontB.xy/frontB.w-frontA.xy/frontA.w)*viewportPx.zw;
  float len=length(delta);
  if(len < 0.0001) {gl_Position=vec4(2.,2.,2.,1.);return;}
  normalPx=vec2(-delta.y,delta.x)/len;
  originPx=viewportPx.xy+(.5*frontA.xy/frontA.w+.5)*viewportPx.zw;
  arcLength=distance(startPoint,endPoint)*mix(ta,tb,corner.x);
  gl_Position=mix(frontA,frontB,corner.x);
  // Keep MSAA from clipping the analytic edge a second time.
  gl_Position.xy+=normalPx*corner.y*(widthPx+2.5)*gl_Position.w/viewportPx.zw;
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */`
uniform vec3 ink;
uniform float alpha;
uniform float widthPx;
uniform vec3 dash;
uniform float trimStart, trimEnd, lineLength;
varying vec2 originPx;
varying vec2 normalPx;
varying float arcLength;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
  if (arcLength<trimStart || arcLength>lineLength-trimEnd) discard;
  if (dash.y>0.0 && mod(arcLength*dash.z,dash.x+dash.y)>dash.x) discard;
  // Coverage of a single device pixel, including subpixel widths.
  float d=dot(gl_FragCoord.xy-originPx,normalPx);
  float r=0.5*widthPx;
  float coverage=min(r,d+0.5)-max(-r,d-0.5);
  if(coverage<=0.0 || alpha<=0.0) discard;
  #include <logdepthbuf_fragment>
  gl_FragColor=vec4(ink,alpha*min(1.0,coverage));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <premultiplied_alpha_fragment>
}`;
export function attachReadingWidth(THREE,seg,widthPx){
  const data=seg?.geometry?.getAttribute('position');
  if (!seg?.isLine || data?.count!==2 || !Number.isFinite(widthPx) || widthPx<=0)
    throw new Error('A fixed 2-point line and a positive width in CSS px are required');
  if (seg.userData.readingWidthPx != null) throw new Error('Width already attached');
  const base=seg.material, original=base.visible;
  const a=new THREE.Vector3().fromBufferAttribute(data,0);
  const b=new THREE.Vector3().fromBufferAttribute(data,1);
  const geom=new THREE.BufferGeometry();
  // World-space endpoints retained so Viewer framing sees exactly the same box.
  geom.setAttribute('position',new THREE.Float32BufferAttribute([...a,...a,...b,...b],3));
  geom.setAttribute('corner',new THREE.Float32BufferAttribute([0,-1,0,1,1,-1,1,1],2));
  geom.setIndex([0,2,1,2,3,1]);
  const u={startPoint:{value:a},endPoint:{value:b},viewportPx:{value:new THREE.Vector4()},
    widthPx:{value:widthPx},ink:{value:base.color.clone()},alpha:{value:base.opacity},
    dash:{value:new THREE.Vector3(1,0,1)},trimStart:{value:0},trimEnd:{value:0},lineLength:{value:a.distanceTo(b)}};
  const mat=new THREE.ShaderMaterial({
    uniforms:u,vertexShader,fragmentShader,transparent:true,
    depthTest:base.depthTest,depthWrite:base.depthWrite,depthFunc:base.depthFunc,
    toneMapped:base.toneMapped,premultipliedAlpha:base.premultipliedAlpha,
    blending:base.blending,side:THREE.FrontSide
  });
  const mesh=new THREE.Mesh(geom,mat);
  mesh.renderOrder=seg.renderOrder;
  mesh.raycast=()=>{}; // parent raycast handles the original line
  mesh.userData.readingStroke=true;
  const initialLinewidth=base.linewidth || 1;
  mesh.onBeforeRender=renderer=>{
    renderer.getCurrentViewport(u.viewportPx.value);
    const adaptive=base.linewidth>0 ? base.linewidth/initialLinewidth : 1;
    u.widthPx.value=widthPx*renderer.getPixelRatio()*adaptive;
    u.ink.value.copy(base.color);
    // At this point the normal Viewer comparison pass has attenuated the parent.
    // Do not multiply the child's opacity a second time.
    u.alpha.value=base.opacity;
    if(base.isLineDashedMaterial)u.dash.value.set(base.dashSize,base.gapSize,base.scale??1);
    mat.depthWrite=base.depthWrite;
    mat.depthTest=base.depthTest;
  };
  function setWidth(px){
    if(!Number.isFinite(px)||px<=0) throw new Error('Invalid reading width');
    seg.userData.readingWidthPx=widthPx=px;
  }
  function dispose(){
    seg.remove(mesh);base.visible=original;delete seg.userData.readingWidthPx;
    geom.dispose();mat.dispose();
  }
  setWidth(widthPx);
  base.visible=false;
  seg.add(mesh);
  return {mesh,setWidth,dispose};
}
