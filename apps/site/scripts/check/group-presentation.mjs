import assert from 'node:assert/strict';
import {groupPresentation,representativeJoin} from '../../../reconstruction/ssot/shared/groupPresentation.js';
import {boundedArrowSize} from '../../../reconstruction/ssot/shared/renderConventions.js';
const id=n=>'12000000-0000-4000-8000-'+String(n).padStart(12,'0');
const surf=(n,plane,position,color='#40b8c8')=>({meta:{uuid:id(n)},signification:{name:'面'+n},appearance:{plane,position,size:[20,20],color,opacity:.2,frames:[0]}});
const point=(n,position)=>({meta:{uuid:id(n)},signification:{name:'点'+n},appearance:{position,frames:[0],marker:{primitive:'none',text:{content:'点'+n,size:8,pose:{front:[0,1,0],up:[0,0,1]}}}}});
export const fixture={
 document_meta:{document_uuid:id(100),document_title:'群の表示検査',version:'1.0.0',author:'3DSL-test',created_at:'2026-12-31T00:00:00Z',revised_at:'2026-12-31T00:00:00Z',schema_uri:'https://3dsl.jp/schemas/release/v2.1.0/3DSS.schema.json#v2.1.0'},
 points:[point(1,[0,0,0]),point(2,[0,25,0]),point(3,[40,0,0]),point(4,[0,5,0])],
 surfaces:[surf(10,'xy',[10,-10,0]),surf(11,'yz',[0,10,10]),surf(12,'xy',[10,30,20]),surf(13,'xz',[50,0,10],'#db966a'),surf(14,'yz',[40,10,10],'#db966a')],
 groups:[{id:id(20),label:'青群',element_refs:[id(1),id(10),id(11),id(12)],representative_ref:id(1)},
 {id:id(21),label:'共有群',element_refs:[id(2),id(10),id(11)],representative_ref:id(2)},
 {id:id(22),label:'親群',element_refs:[id(3)],group_refs:[id(20),id(21)],representative_ref:id(3)},
 {id:id(23),label:'辺接合',element_refs:[id(3),id(13),id(14)],representative_ref:id(3)}]
};
const a=fixture.surfaces[0].appearance,b=fixture.surfaces[1].appearance;
const expected=[[0,0,0],[20,0,0],[0,0,20]];
assert.deepEqual(representativeJoin(a,b),expected);
assert.deepEqual(representativeJoin(b,a),[expected[0],expected[2],expected[1]]);
for(const [p,q,pa,pb] of [['yz','xz',[0,10,-10],[10,0,10]],['xz','xy',[-10,0,10],[10,10,0]]]){
 const triangle=representativeJoin({...a,plane:p,position:pa},{...b,plane:q,position:pb});
 assert(triangle,'cyclic permutation');assert(triangle.every(v=>v[p==='yz'?2:0]===0));
}
for(const bad of [{...b,position:[0,-10,10]},{...b,position:[0,11,10]},{...b,position:[10,0,0]},{...b,plane:'xy'}])assert.equal(representativeJoin(a,bad),null);
const before=JSON.stringify(fixture);
const plan=groupPresentation(fixture);
assert.equal(plan.joins.length,2);
assert.deepEqual(plan.joins[0].groups,[id(20),id(21)]);
assert.deepEqual(plan.joins[0].vertices,expected);
assert(!plan.joins.some(j=>j.groups.includes(id(22))||j.groups.includes(id(23))));
assert.equal(plan.labels.length,4);
assert.equal(plan.labels[0].anchor,id(1));
assert.equal(plan.labels[0].color,a.color);
assert(!plan.labels.some(l=>l.members.includes(id(4))));
assert.equal(JSON.stringify(fixture),before);
assert.deepEqual(boundedArrowSize(1,4,2),{height:.5,radius:.25});
assert.deepEqual(boundedArrowSize(40,2,.6),{height:2,radius:.6});
console.log('Group presentation: A / axis permutation / shared edge / non-contact / multiple contacts / overlap / nesting / membership / immutability / short arrows PASS');
