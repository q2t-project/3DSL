// Shared server-side projection for current Library cards; this is a simplified overview, not a Viewer.
export function previewColor(hex, fallback = "#c1daec") {
  if (!/^#[0-9a-f]{6}$/i.test(hex ?? "")) return fallback;
  const rgb = hex.slice(1).match(/../g).map(x => parseInt(x, 16));
  const lum = (channels) => channels.map(v => {
    const q = v / 255;
    return q <= .04045 ? q / 12.92 : ((q + .055) / 1.055) ** 2.4;
  }).reduce((sum, q, i) => sum + q * [.2126, .7152, .0722][i], 0);
  // Tiny strokes need sufficient visibility against black even after overview attenuation.
  let result = rgb;
  for (let mix = 0; lum(result.map(x => Math.round(.68 * x))) < .15 && mix < 1; ) {
    mix = Math.min(1, mix + .05);
    result = rgb.map(x => Math.round(x + (255 - x) * mix));
  }
  return "#" + result.map(x => x.toString(16).padStart(2, "0")).join("");
}

export function projectWorkPreview(scene, openingFrame, lineKeys) {
  const visible = ({ appearance: { frames, visible } }) => visible !== false && (Array.isArray(frames)
    ? frames.length === 0 || frames.includes(openingFrame)
    : frames == null || frames === openingFrame);
  const project = ([x,y,z], dimension = 3) => ({ x: (y-x)*.866, y: (x+y)*.5-(dimension === 2 ? 0 : z) });
  let selectedLines = (scene.lines ?? []).filter(visible);
  let selectedPoints = (scene.points ?? []).filter(visible);
  if (lineKeys) {
    const wanted = new Set(lineKeys);
    if (!wanted.size || wanted.size !== lineKeys.length) throw new Error("Invalid overview route");
    selectedLines = selectedLines.filter(l => (l.meta?.tags ?? []).some(tag => tag.startsWith("x:key/") && wanted.has(tag.slice(6))));
    if (selectedLines.length !== wanted.size) throw new Error("Representative route no longer matches the model");
    const refs = new Set(selectedLines.flatMap(l => [l.appearance.end_a?.ref,l.appearance.end_b?.ref]));
    selectedPoints = selectedPoints.filter(p => refs.has(p.meta.uuid));
    if (selectedPoints.length !== refs.size) throw new Error("Representative route endpoint missing");
  }
  const points = selectedPoints.flatMap(({ appearance, meta }) => appearance.position
    ? [{ id: meta.uuid, ...project(appearance.position), position: appearance.position, marker: appearance.marker }] : []);
  const byId = new Map(points.map(p => [p.id,p]));
  const links = selectedLines.flatMap(({appearance, meta}) => {
    const a = byId.get(appearance.end_a?.ref ?? ""), b = byId.get(appearance.end_b?.ref ?? "");
    if (!a || !b) return [];
    const geometry = appearance.geometry;
    const vertices = appearance.line_type === "polyline" ? geometry?.polyline_points ?? [] : [];
    const path = vertices.length ? [a.position, ...vertices, b.position].map(pos => project(pos, geometry?.dimension)) : [a,b];
    return [{id:meta?.uuid, route:path.filter((point,i) => i === 0 || point.x !== path[i-1].x || point.y !== path[i-1].y), color:appearance.color}];
  });
  if (!points.length) throw new Error("Preview frame has no positioned points");
  if (lineKeys && links.length !== selectedLines.length) throw new Error("Representative route projection lost a line");
  const bounds = [...points,...links.flatMap(link => link.route)];
  const xs = bounds.map(p=>p.x), ys=bounds.map(p=>p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs)-left, height = Math.max(...ys)-top;
  const scale = Math.min(270/Math.max(1,width),112/Math.max(1,height));
  const onCard = ({x,y}) => ({x:160+(x-left-width/2)*scale,y:76+(y-top-height/2)*scale});
  const projected = points.map(p => ({...p,...onCard(p),color:previewColor(p.marker?.common?.color)}));
  const strokes = links.map(({id,route,color}) => {
    const coords=route.map(onCard);
    return {id,a:coords[0],b:coords[coords.length-1],bends:coords.length>2?coords.map(p=>`${p.x},${p.y}`).join(" "):null,color:previewColor(color,"#9caec0")};
  });
  // A tiny overview can omit text. Retain up to three leaders without clipping or overlapping.
  const labels=[];
  const used=[];
  const ordered=projected.filter(p=>typeof p.marker?.text?.content==="string")
    .sort((a,b)=>(b.marker?.text?.size??0)-(a.marker?.text?.size??0));
  for (const p of ordered.slice(0,3)) {
    const text=p.marker.text.content;
    const w=[...text].reduce((sum,ch)=>sum+(/^[\x00-\x7f]$/.test(ch)?6:10),0)+4;
    if (w>310) continue;
    const x=Math.min(315-w,Math.max(5,p.x+4)), y=Math.max(12,p.y-5);
    const area={left:x-2,right:x+w,top:y-10,bottom:y+3};
    if (area.bottom>150 || used.some(b=>area.left<b.right&&area.right>b.left&&area.top<b.bottom&&area.bottom>b.top)) continue;
    used.push(area); labels.push({...p,labelX:x,labelY:y});
  }
  return {projected,strokes,labels};
}
