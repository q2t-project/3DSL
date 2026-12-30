// UUIDs define identity. The order of a reading is independent of the 3DSS arrays.
import { workEntries } from './workEntries.mjs';

function unique(items, key) {
  const indexed = new Map(items.map(item => [key(item),item]));
  if (indexed.size !== items.length || [...indexed.keys()].some(k => !k))
    throw Error('Missing or duplicate UUID');
  return indexed;
}
const endpoints = ({appearance:a}) => [a.end_a.ref, a.end_b.ref];
const fallback = '#d0dce6';

export function projectWorkEntry(id, doc) {
  const spec = workEntries[id];
  if (!spec) return null;
  const {frame,terms,lines,cases} = spec;
  const points = unique(doc.points, p=>p.meta.uuid);
  const edges = unique(doc.lines, l=>l.meta.uuid);
  const core = unique(terms, t=>t.id);
  unique(lines, l=>l);
  const inView = p => p && (!p.appearance.frames?.length || p.appearance.frames.includes(frame))
    && p.appearance.visible !== false;
  function check(ok, value) {
    if (!ok) throw Error('Invalid work entry ' + id + ' / ' + value);
  }
  for (const u of core.keys()) {
    const p = points.get(u), t = p?.appearance.marker?.text;
    check(inView(p) && t?.content?.trim() && t.pose && !edges.has(u),u);
  }
  for (const u of lines) {
    const l = edges.get(u);
    check(inView(l) && endpoints(l).every(p=>core.has(p)) &&
      l.appearance.line_type === 'straight' && !points.has(u),u);
  }
  for (const u of core.keys()) check(lines.some(l=>endpoints(edges.get(l)).includes(u)),u);
  for (const c of cases) {
    check(c.points.length && c.lines.length && c.points.every(u=>core.has(u)) &&
      c.lines.every(u=>lines.includes(u) && endpoints(edges.get(u)).every(p=>c.points.includes(p))),c.label);
  }

  // Only send the relevant projection. Production notes stay out of the page.
  const nodes = [...points.values()].filter(inView).map(({meta,appearance:a})=>{
    const t = a.marker?.text;
    return {id:meta.uuid, pos:a.position, text:core.has(meta.uuid) ? (core.get(meta.uuid).label || t.content) : '', size:t?.size || 0,
      front:t?.pose?.front, up:t?.pose?.up, color:t?.color || a.marker?.common?.color || fallback};
  });
  const visible = new Set(nodes.map(n=>n.id));
  const links = [];
  for (const l of edges.values()) {
    if (!inView(l)) continue;
    const ends = endpoints(l);
    if (!ends.every(p=>visible.has(p))) continue;
    const {meta,appearance:a,signification:s} = l;
    const reverse = s.sense === 'b_to_a';
    const via = a.geometry?.polyline_points || [];
    if (reverse) ends.reverse();
    const detail = lines.includes(meta.uuid) ? {
      caption:spec.captions?.[meta.uuid] || s.caption || '', ink:a.caption_text?.color || a.color || fallback,
      pose:a.caption_text?.pose, writing:a.caption_text?.writing_mode
    } : {};
    links.push({id:meta.uuid, from:ends[0], to:ends[1], sense:s.sense, style:a.line_style || 'solid',
      via:reverse ? [...via].reverse() : via, color:a.color || fallback, ...detail});
  }
  const stable = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  return {...spec, id, nodes:nodes.sort(stable), links:links.sort(stable)};
}
