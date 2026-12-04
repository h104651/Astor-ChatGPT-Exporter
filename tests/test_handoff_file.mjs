import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {buildHandoff} from '../extension/handoff.js';
const dir=await mkdtemp(join(tmpdir(),'astor-handoff-'));
try{
  const file=join(dir,'handoff.json');
  const c={title:'Synthetic',exported_at:'2026-12-04T00:00:00Z',source:'same_origin_session_api',completeness:'api_active_chain_validated',messages:[{id:'u',role:'user',text:'question'},{id:'a',role:'assistant',text:'answer'}]};
  const b=await buildHandoff(c),bytes=JSON.stringify(b)+'\n';
  await writeFile(file,bytes);
  const expected=createHash('sha256').update(bytes).digest('hex');
  let p=spawnSync(process.execPath,['scripts/verify-handoff.mjs',file,expected],{encoding:'utf8'});
  assert.equal(p.status,0,p.stderr);let r=JSON.parse(p.stdout);assert.equal(r.file_sha256,expected);assert.equal(r.embedded_integrity,true);assert.equal(r.expected_file_hash_matches,true);
  p=spawnSync(process.execPath,['scripts/verify-handoff.mjs',file,'0'.repeat(64)],{encoding:'utf8'});assert.equal(p.status,1);
  await writeFile(file,bytes.replace('answer','tampered'));
  p=spawnSync(process.execPath,['scripts/verify-handoff.mjs',file],{encoding:'utf8'});assert.equal(p.status,1);assert.equal(JSON.parse(p.stdout).embedded_integrity,false);
}finally{await rm(dir,{recursive:true,force:true});}
console.log('PASS: standalone offline file SHA-256, expected checksum comparison, payload/body tampering refusal');
