import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectWorkPreview,previewColor} from "../../src/lib/workPreview.mjs";
const read = path => readFileSync(new URL(path,import.meta.url),"utf8");
const content = "../../../../packages/3dss-content/library/";
const finance = read("../../src/works/finance-atlas/atlas.html");
const routes = JSON.parse(finance.match(/<script id="routes" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const cases = [["26112101",0],["26112201",135],["26120301",0],["26120901",0],["26121101",0],["26111901",1],["26120302",1]];
for (const [id,frame] of cases) {
  const model=JSON.parse(read(content+id+"/model.3dss.json"));
  const keys=id==="26120901"?routes["k-overview"].edges:undefined;
  const scene=model.scene??model;
  const {projected,strokes}=projectWorkPreview(scene,frame,keys);
  assert.ok(projected.length && strokes.length,id);
  assert.ok(projected.every(p=>p.x>=0 && p.x<=320 && p.y>=0 && p.y<=152),id);
  if (id === "26120301") {
    const original = scene.lines.filter(({appearance})=>appearance.line_type==="polyline" && appearance.frames.includes(0) && appearance.geometry.polyline_points.length>2);
    assert.deepEqual(strokes.filter(stroke=>stroke.bends).map(stroke=>stroke.bends.split(/\s+/).length), original.map(line=>line.appearance.geometry.polyline_points.length));
  }
  if (keys) {
    assert.equal(strokes.length,keys.length);
    assert.throws(()=>projectWorkPreview(scene,frame,[...keys,"missing-key"]),/no longer matches/);
  }
  console.log(id,frame,projected.length,strokes.length);
}
assert.equal(previewColor("#a6ddcf"),"#a6ddcf");
assert.notEqual(previewColor("#222222"),"#222222");
const index=read("../../src/pages/library/index.astro");
assert.match(index,/<WorkPreview [^>]*route=\{previewRoutes\[item.id\]\}/);
assert.doesNotMatch(index,/overviewImages\[/);
assert.match(read("../../src/components/WorkPreview.astro"),/viewBox="0 0 320 152"[^>]*background:var\(--ui-model-bg\)/);
assert.match(read("../../../reconstruction/ssot/shared/site-tokens.css"),/--ui-model-bg:\s*#000000;/);

await import("./library-motion.mjs");

await import("./work-entries.mjs");
