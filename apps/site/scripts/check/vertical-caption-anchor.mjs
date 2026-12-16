import assert from 'node:assert/strict';
import { usesSideCaptionAnchor, sideCaptionCenterOffset } from '../../../reconstruction/ssot/shared/renderConventions.js';

for (let axis = 0; axis < 3; axis++) {
  const delta = [0, 0, 0];
  delta[axis] = 12;
  for (const [sense, sign] of [['a_to_b', 1], ['b_to_a', -1]]) {
    const up = [0, 0, 0];
    up[axis] = sign;
    assert.equal(usesSideCaptionAnchor('vertical-rl', sense, 'straight', up, delta), true);
    assert.equal(usesSideCaptionAnchor('vertical-rl', sense, 'straight', up.map(v => -v), delta), false);
    assert.equal(usesSideCaptionAnchor('horizontal-tb', sense, 'straight', up, delta), false);
    assert.equal(usesSideCaptionAnchor('vertical-rl', 'neutral', 'straight', up, delta), false);
    assert.equal(usesSideCaptionAnchor('vertical-rl', sense, 'polyline', up, delta), false);
    assert.equal(usesSideCaptionAnchor('vertical-rl', sense, 'straight', up, [0, 0, 0]), false);
  }
}
for (const [width, size] of [[3, 4], [20, 8], [0.625, 2]]) {
  assert.equal(sideCaptionCenterOffset(width, size) - width / 2, size / 8);
}
console.log('[vertical-caption-anchor] PASS directed placement, unchanged other cases, clearance');


// Check the current published models, not historical fixed editions. Legacy
// horizontal and non-straight captions require separate content review.
import { readFile } from 'node:fs/promises';
let checked = 0;
const models = [
  '../../src/works/meta-atlas/versions/2.1.0-draft.7/3DSL_WholeStructure.3dss.json',
  ...['26112101','26112201','26120301','26120901','26121101'].map(id => '../../../../packages/3dss-content/library/'+id+'/model.3dss.json'),
];
for (const url of models) {
  const model=JSON.parse(await readFile(new URL(url,import.meta.url),'utf8'));
  const points=new Map(model.points.map(p=>[p.meta.uuid,p.appearance.position]));
  for (const l of model.lines) {
    const a=l.appearance, sense=l.signification.sense;
    if (a.caption_text?.writing_mode!=='vertical-rl' || !['a_to_b','b_to_a'].includes(sense) ||
        (a.line_type ?? 'straight')!=='straight' || a.geometry ||
        a.arrow?.placement!==(sense==='a_to_b'?'end_b':'end_a') || a.arrow?.auto_orient===false) continue;
    const A=points.get(a.end_a.ref), B=points.get(a.end_b.ref);
    if (!A||!B) continue;
    const delta=B.map((v,i)=>v-A[i]);
    if (delta.filter(v=>Math.abs(v)>1e-8).length!==1) continue;
    const u=a.caption_text.pose.up;
    assert(usesSideCaptionAnchor('vertical-rl',sense,'straight',u,delta),model.document_meta.version+' '+l.meta.uuid+' '+l.signification.caption);
    checked++;
  }
}
assert.equal(checked,655,'the audited six public current editions cover 655 eligible directional relations');
console.log('[caption-head-direction] PASS '+checked+' current original directed vertical captions');
