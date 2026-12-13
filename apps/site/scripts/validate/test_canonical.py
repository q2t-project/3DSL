"""Synthetic protocol/inventory tests; not a substitute for repository AJV."""
import hashlib,json,shutil,subprocess,tempfile
from pathlib import Path
SCRIPT=Path(__file__).with_name('3dss-canonical.mjs')
SCHEMA={'$id':'https://3dsl.jp/schemas/release/v2.0.0/3DSS.schema.json','$anchor':'v2.0.0'}
RUNNER='''import fs from 'node:fs'; const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8')); if(d.mode==='crash') throw new Error('test crash'); if(d.mode==='signal') process.kill(process.pid,'SIGTERM'); if(d.mode==='falsezero'){console.log('ok = false'); process.exit(0)} if(d.mode==='falseclean'){console.log('ok = false'); process.exit(1)} if(d.valid){console.log('ok = true')}else{console.log('ok = false'); console.error('/: rejected');process.exitCode=1;}'''
def put(p,b): p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
def blob(b): return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def run(case,expected):
 with tempfile.TemporaryDirectory() as td:
  repo=Path(td);root=repo/'apps/site';app=root/'scripts/validate';app.mkdir(parents=True);shutil.copy(SCRIPT,app/SCRIPT.name);(app/'3dss.mjs').write_text(RUNNER)
  sources=[repo/'packages/schemas',root/'public/schemas'];schema=json.dumps(SCHEMA).encode()
  for s in sources:
   put(s/'3DSS.schema.json',schema);put(s/'release/v2.0.0/3DSS.schema.json',schema)
  c=[repo/'packages/3dss-content/canonical',root/'public/3dss/canonical'];m={'version':'v2.0.0','valid':{},'invalid':{}}
  def fixture(k,name,b):
   for x in c:put(x/k/name,b)
   m[k][name]=blob(b)
  fixture('valid','v.3dss.json',b'{"valid":true}');fixture('invalid','i.3dss.json',b'{"valid":false}')
  if case in ['malformed JSON','crash','signal','falsezero','falseclean','unexpected valid']:
   b={'malformed JSON':b'{','unexpected valid':b'{"valid":true}'}.get(case,json.dumps({'mode':case}).encode());fixture('invalid','i.3dss.json',b)
  if case=='unexpected invalid':fixture('valid','v.3dss.json',b'{"valid":false}')
  if case=='empty valid':
   for x in c:(x/'valid/v.3dss.json').unlink()
   m['valid']={}
  if case=='empty invalid':
   for x in c:(x/'invalid/i.3dss.json').unlink()
   m['invalid']={}
  if case=='missing runner':(app/'3dss.mjs').unlink()
  if case=='missing frozen':(sources[1]/'release/v2.0.0/3DSS.schema.json').unlink()
  if case=='mirror schema differs':put(sources[1]/'3DSS.schema.json',b'{}')
  if case=='source schema differs':put(sources[0]/'3DSS.schema.json',b'{}')
  if case=='wrong schema id':
   for s in sources:
    put(s/'3DSS.schema.json',b'{}');put(s/'release/v2.0.0/3DSS.schema.json',b'{}')
  if case=='missing source':(c[0]/'invalid/i.3dss.json').unlink()
  if case=='missing mirror':(c[1]/'invalid/i.3dss.json').unlink()
  if case=='changed source':put(c[0]/'valid/v.3dss.json',b'{}')
  if case=='changed mirror':put(c[1]/'valid/v.3dss.json',b'{}')
  if case=='extra mirror':put(c[1]/'valid/extra.3dss.json',b'{}')
  if case=='wrong version':m['version']='v1.1.4'
  (app/'3dss-canonical.inventory.json').write_text(json.dumps(m))
  if case=='missing inventory':(app/'3dss-canonical.inventory.json').unlink()
  r=subprocess.run(['node',str(app/SCRIPT.name)],capture_output=True,text=True,timeout=8)
  assert r.returncode==expected,(case,r.returncode,r.stdout,r.stderr)
  print(case,':',r.returncode)
CASES={0:['valid and invalid'],1:['malformed JSON','crash','signal','falsezero','falseclean','unexpected valid','unexpected invalid'],2:['empty valid','empty invalid','missing runner','missing frozen','mirror schema differs','source schema differs','wrong schema id','missing source','missing mirror','changed source','changed mirror','extra mirror','wrong version','missing inventory']}
for expected,cases in CASES.items():
 for case in cases:run(case,expected)
print(f'{sum(map(len,CASES.values()))} expected outcomes (synthetic protocol and inventory only)')
