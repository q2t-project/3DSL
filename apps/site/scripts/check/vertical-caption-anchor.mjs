import assert from 'node:assert/strict';
import { hasAlignedCaptionHead, usesSideCaptionAnchor, sideCaptionCenterOffset } from '../../../reconstruction/ssot/shared/renderConventions.js';

for (let axis = 0; axis < 3; axis++) {
  for (const deltaSign of [1, -1]) {
    const delta = [0, 0, 0];
    delta[axis] = 12 * deltaSign;
    for (const [sense, sign] of [['a_to_b', 1], ['b_to_a', -1]]) {
      const up = [0, 0, 0];
      up[axis] = sign * deltaSign;
      const oldUp = up.map(v => -v);
      assert.equal(hasAlignedCaptionHead('vertical-rl', sense, 'straight', up, delta), true);
      assert.equal(hasAlignedCaptionHead('vertical-rl', sense, 'straight', oldUp, delta), false);
      assert.equal(usesSideCaptionAnchor('vertical-rl', sense, 'straight', up, delta), true);
      assert.equal(usesSideCaptionAnchor('vertical-rl', sense, 'straight', oldUp, delta), true);
      const cross = [0, 0, 0];
      cross[(axis + 1) % 3] = 1;
      for (const check of [hasAlignedCaptionHead, usesSideCaptionAnchor]) {
        for (const pose of [up, oldUp]) {
          assert.equal(check('horizontal-tb', sense, 'straight', pose, delta), false);
          assert.equal(check('vertical-rl', 'neutral', 'straight', pose, delta), false);
          assert.equal(check('vertical-rl', 'bidirectional', 'straight', pose, delta), false);
          assert.equal(check('vertical-rl', sense, 'polyline', pose, delta), false);
          assert.equal(check('vertical-rl', sense, 'straight', pose, [0, 0, 0]), false);
        }
        assert.equal(check('vertical-rl', sense, 'straight', cross, delta), false);
        assert.equal(check('vertical-rl', sense, 'straight', [], delta), false);
        assert.equal(check('vertical-rl', sense, 'straight', up, [Infinity, 0, 0]), false);
      }
      assert.deepEqual(oldUp, up.map(v => -v), 'rendering does not change the historical up vector');
    }
  }
}
for (const [width, size] of [[3, 4], [20, 8], [0.625, 2]]) {
  assert.equal(sideCaptionCenterOffset(width, size) - width / 2, size / 8);
}
console.log('[vertical-caption-anchor] PASS directed placement, unchanged other cases, clearance');


// Current editions must satisfy both checks; the frozen historical edition
// must render with side anchoring but must not pass the current head-direction check.
import { readFile } from 'node:fs/promises';
let checked = 0;
let historicalChecked = 0;
const models = [
  '../../src/works/meta-atlas/versions/2.1.0-draft.7/3DSL_WholeStructure.3dss.json',
  ...['26112101','26112201','26120301','26120901','26121101'].map(id => '../../../../packages/3dss-content/library/'+id+'/model.3dss.json'),
  '../../src/works/meta-atlas/versions/2.1.0-draft.6/3DSL_WholeStructure.3dss.json',
];
for (const url of models) {
  const model=JSON.parse(await readFile(new URL(url,import.meta.url),'utf8'));
  const historical = url.includes('/2.1.0-draft.6/');
  if (historical) assert.equal(model.document_meta.version, '2.1.0-draft.6');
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
    const context = model.document_meta.version+' '+l.meta.uuid+' '+l.signification.caption;
    const before = [...u];
    assert(usesSideCaptionAnchor('vertical-rl',sense,'straight',u,delta), 'rendering: '+context);
    assert.equal(hasAlignedCaptionHead('vertical-rl',sense,'straight',u,delta), !historical, 'authoring: '+context);
    assert.deepEqual(u, before, 'read-only pose: '+context);
    if (historical) historicalChecked++;
    else checked++;
  }
}
// Tractatus v0.10.1 replaces 37 audited directional relations with 245.
// The other five current editions still account for 618; historical count is unchanged.
assert.equal(checked,618 + 245,'the audited six public current editions cover 863 eligible directional relations');
console.log('[caption-head-direction] PASS '+checked+' current original directed vertical captions');
assert.equal(historicalChecked,142,'all frozen draft.6 directed captions must retain side anchoring');
console.log('[caption-head-compatibility] PASS '+historicalChecked+' historical captions render without passing current authoring direction');
