import assert from 'node:assert/strict';
import { usesSideCaptionAnchor, sideCaptionCenterOffset } from '../../../reconstruction/ssot/shared/renderConventions.js';

for (let axis = 0; axis < 3; axis++) {
  const delta = [0, 0, 0];
  delta[axis] = 12;
  for (const [sense, sign] of [['a_to_b', -1], ['b_to_a', 1]]) {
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
