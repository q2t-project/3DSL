// Run after sync:3dss-content with node scripts/check/home-presentation.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import shots from '../../src/lib/gallery.json' with {type:'json'};
import {sample,tour,preview} from '../../src/lib/timeline.js';
import {buildShot} from '../../src/lib/build-shot.js';
import {draw} from '../../src/lib/draw.js';

assert.equal(new Set(shots.map(s=>s.id)).size,14);
assert.equal(tour.duration,25000);
for(const [ms,...pose] of tour.frames) assert.deepEqual(sample(tour,ms).pose,pose);
for(const [id,a,b] of tour.lights){
  assert.ok(a>=0 && b>a && b<=tour.duration);
  assert.ok(sample(tour,a).lights.some(([line,f])=>line===id && f===0));
  assert.ok(!sample(tour,b).lights.some(([line])=>line===id));
}
for(const [i,shot] of shots.entries()){
  const model=JSON.parse(readFileSync(new URL(`../../public/_data/library/${shot.id}/model.3dss.json`,import.meta.url)));
  const m=buildShot(shot,model,i);
  assert.equal(draw(m,0),draw(m,1));
  assert.notEqual(draw(m,0),draw(m,.6));
  for(let n=0;n<40;n++) assert.doesNotMatch(draw(m,n/40),/NaN|Infinity|undefined/);
  const track={...preview,links:m.links};
  const reversed=buildShot(shot,{...model,points:model.points.reverse(),lines:model.lines.reverse()},i);
  assert.deepEqual(m.nodes,reversed.nodes);
  assert.deepEqual(m.links.map(k=>m.edges[k]),reversed.links.map(k=>reversed.edges[k]));
  assert.equal(sample(track,preview.duration*.6).pose[0],1);
}
console.log('Home presentation OK',shots.length);
