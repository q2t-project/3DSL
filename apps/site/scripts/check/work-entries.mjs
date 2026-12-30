import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectWorkEntry} from '../../src/lib/projectWorkEntry.mjs';
import {workEntries} from '../../src/lib/workEntries.mjs';

const library = new URL('../../../../packages/3dss-content/library/', import.meta.url);
const published = JSON.parse(readFileSync(new URL('../../public/_data/library/library_index.json',import.meta.url))).items;
let terms=0, lines=0, cases=0;
for (const [id,spec] of Object.entries(workEntries)) {
  assert(published.some(item=>item.id===id&&!item.hidden), id+' has no public work');
  const doc=JSON.parse(readFileSync(new URL(id+'/model.3dss.json', library)));
  const original=projectWorkEntry(id,doc);
  assert.deepEqual(projectWorkEntry(id,{...doc, points:[...doc.points].reverse(), lines:[...doc.lines].reverse()}), original);
  const core=doc.points.find(p=>p.meta.uuid===spec.terms[0].id);
  const first=doc.lines.find(l=>l.meta.uuid===spec.lines[0]);
  for (const [key,part] of [['points',core],['lines',first]]) {
    assert.throws(()=>projectWorkEntry(id,{...doc,[key]:doc[key].filter(x=>x!==part)}), /Invalid work entry/);
    assert.throws(()=>projectWorkEntry(id,{...doc,[key]:doc[key].concat(part)}), /duplicate UUID/);
  }
  for(const uid of spec.lines){
    const edge=original.links.find(l=>l.id===uid);
    assert(edge && edge.caption && ['neutral','a_to_b','b_to_a'].includes(edge.sense),id+' / '+uid);
    const [a,b]=[edge.from,edge.to].map(u=>original.nodes.find(p=>p.id===u));
    assert.equal(a.pos.filter((x,i)=>x!==b.pos[i]).length,1,'non-axial edge '+uid);
  }
  // Only concepts and relations belong to the default layer.
  const foreground = [spec.opening, spec.question, spec.lead, spec.legend,
    ...original.nodes.map(n=>n.text), ...original.links.map(l=>l.caption),
    ...spec.terms.map(t=>t.note), ...spec.cases.flatMap(c=>[c.label,c.text])];
  assert.doesNotMatch(foreground.join(' '),/スイッチ|ランプ|作文|窓、|駒|列車|宿泊施設|[0-9]+箱|[0-9]+万円|A社|株主甲|新規融資60/,id);
  for (const key of Object.keys(spec.captions || {})) assert(spec.lines.includes(key), id);
  if (spec.example) {
    assert(spec.example.title && spec.example.intro,id);
    for (const term of spec.terms) assert(term.example && term.note !== term.example,id);
    for (const c of spec.cases) assert(c.example?.label && c.example.text && c.text !== c.example.text,id);
  }
  assert.equal(spec.cases.length,2);
  assert.notEqual(spec.cases[0].label,spec.cases[1].label);
  assert.notDeepEqual(new Set(spec.cases[0].lines),new Set(spec.cases[1].lines));
  terms+=spec.terms.length; lines+=spec.lines.length; cases+=spec.cases.length;
}
console.log('[check:work-entries] PASS',Object.keys(workEntries).length,'works',terms,'terms',lines,'relations',cases,'readings');
