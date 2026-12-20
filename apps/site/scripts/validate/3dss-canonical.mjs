// Canonical suite: fixed schema, reviewed fixture inventory, and explicit runner outcomes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO=path.resolve(ROOT,'..','..');
const VERSION='v2.0.0';
const ID=`https://3dsl.jp/schemas/release/${VERSION}/3DSS.schema.json`;
const frozen=path.join(ROOT,'public/schemas/release',VERSION,'3DSS.schema.json');
const primary=path.join(ROOT,'public/schemas/3DSS.schema.json');
const runner=path.join(ROOT,'scripts/validate/3dss.mjs');
const inventory=path.join(ROOT,'scripts/validate/3dss-canonical.inventory.json');
const source=path.join(REPO,'packages/3dss-content/canonical');
const mirror=path.join(ROOT,'public/3dss/canonical');
function blob(raw){return createHash('sha1').update(`blob ${raw.length}\0`).update(raw).digest('hex');}
function list(base,kind){
  return fs.readdirSync(path.join(base,kind),{withFileTypes:true}).filter(e=>e.isFile()&&e.name.endsWith('.3dss.json')).map(e=>e.name).sort();
}
function checkedGroup(manifest,kind){
  const entries=manifest[kind];
  if(!entries||typeof entries!=='object'||Array.isArray(entries))throw new Error(`missing inventory group: ${kind}`);
  const names=Object.keys(entries).sort();
  if(!names.length||names.some(n=>!/^[-\w.]+\.3dss\.json$/.test(n)||!(/^[0-9a-f]{40}$/.test(entries[n]))))throw new Error(`invalid inventory group: ${kind}`);
  for(const base of [source,mirror]){
    if(JSON.stringify(list(base,kind))!==JSON.stringify(names))throw new Error(`fixture inventory mismatch: ${path.relative(REPO,base)}/${kind}`);
    for(const name of names){const f=path.join(base,kind,name);if(blob(fs.readFileSync(f))!==entries[name])throw new Error(`fixture blob mismatch: ${path.relative(REPO,f)}`);}
  }
  return names.map(n=>path.join(mirror,kind,n));
}
function classify(file){
  try{JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){return {type:'INPUT_ERROR',message:String(e)};}
  const r=spawnSync(process.execPath,[runner,file,frozen],{encoding:'utf8',stdio:'pipe',timeout:30000});
  if(r.error||r.signal||r.status===null)return {type:'RUNNER_ERROR',message:String(r.error||r.signal||'no status')};
  const out=(r.stdout||'').trim(),err=(r.stderr||'').trim();
  if(r.status===0&&out==='ok = true'&&!err)return {type:'VALID'};
  if(r.status===1&&out==='ok = false'&&err)return {type:'INVALID',message:err};
  return {type:'RUNNER_ERROR',message:`status=${r.status}\n${out}\n${err}`};
}
try{
  const raw=fs.readFileSync(frozen), schema=JSON.parse(raw.toString('utf8'));
  const schemaCopies=[path.join(REPO,'packages/schemas/release',VERSION,'3DSS.schema.json')];
  const latest=fs.readFileSync(primary);
  const latestVersion=JSON.parse(latest).$anchor;
  if(!/^v\d+\.\d+\.\d+$/.test(latestVersion)||JSON.parse(latest).$id!==`https://3dsl.jp/schemas/release/${latestVersion}/3DSS.schema.json`||[path.join(REPO,'packages/schemas/3DSS.schema.json'),path.join(REPO,'packages/schemas/release',latestVersion,'3DSS.schema.json'),path.join(ROOT,'public/schemas/release',latestVersion,'3DSS.schema.json')].some(p=>!latest.equals(fs.readFileSync(p))))throw Error('latest schema is wrong or unsynced');
  if(schema.$id!==ID||schema.$anchor!==VERSION||schemaCopies.some(p=>!raw.equals(fs.readFileSync(p))))throw new Error('wrong or unsynced canonical schema');
  const manifest=JSON.parse(fs.readFileSync(inventory,'utf8'));
  if(manifest.version!==VERSION)throw new Error('wrong canonical inventory version');
  fs.accessSync(runner,fs.constants.R_OK);
  const groups=[['VALID',checkedGroup(manifest,'valid')],['INVALID',checkedGroup(manifest,'invalid')]];
  let ok=0,ng=0;
  for(const [expected,files] of groups){for(const f of files){const got=classify(f);if(got.type===expected){ok++;}else{ng++;console.error(`[canonical][NG] ${path.relative(ROOT,f)} expected ${expected} got ${got.type}: ${got.message||''}`);}}}
  console.log(`[canonical] ${ng?'FAIL':'OK'} ${VERSION}: valid=${groups[0][1].length}, invalid=${groups[1][1].length}, ok=${ok}, ng=${ng}`);
  if(ng)process.exitCode=1;
}catch(e){console.error('[canonical] BLOCKED:',e.message);process.exitCode=2;}
