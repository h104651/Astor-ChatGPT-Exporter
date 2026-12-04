import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {buildHandoff} from '../extension/handoff.js';
import {packHandoff,unpackHandoff} from '../scripts/handoff-package.mjs';
const root=await mkdtemp(join(tmpdir(),'astor-v11-'));
try{
  const data=Buffer.from([0,1,255,128,55]);
  const file=join(root,'local.bin');await writeFile(file,data);
  const v=await buildHandoff({title:'Synthetic package',url:'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',exported_at:'2026-12-04T00:00:00Z',source:'same_origin_session_api',completeness:'api_active_chain_validated',warnings:[],messages:[{id:'u',role:'user',text:'question',attachment_descriptors:[{name:'local.bin',size_bytes:data.length,mime_type:'application/octet-stream'},{name:'missing.bin'}]},{id:'a',role:'assistant',text:'long '+ '資料😀'.repeat(50000)},{id:'b',role:'user',text:'new'}]});
  const dir=join(root,'pack');
  await packHandoff(v,dir,{chunkBytes:4096,localAttachments:[{attachment_index:0,path:file,confirmed_shareable:true}]});
  const r=await unpackHandoff(dir);assert.deepEqual(r.handoff,v);assert.equal(r.manifest.message_chunks,3);assert.equal(r.attachment_inventory[0].sha256,createHash('sha256').update(data).digest('hex'));assert.equal(r.attachment_inventory[0].platform_identity_verified,false);assert.equal(r.attachment_inventory[1].status,'not_retrieved');assert.deepEqual(await readFile(join(dir,r.attachment_inventory[0].path)),data);
  await assert.rejects(packHandoff(v,dir),/EEXIST/);
  await writeFile(join(dir,r.attachment_inventory[0].path),Buffer.alloc(data.length));await assert.rejects(unpackHandoff(dir),/ATTACHMENT_HASH/);
  const dir2=join(root,'pack2');await packHandoff(v,dir2,{chunkBytes:4096});
  await rm(join(dir2,'messages-000002.jsonl'));await assert.rejects(unpackHandoff(dir2));
  await assert.rejects(packHandoff(v,join(root,'bad'),{localAttachments:[{attachment_index:0,path:file,confirmed_shareable:false}]}),/INVALID_ATTACHMENT_MAP/);
  await assert.rejects(packHandoff(v,join(root,'mismatch'),{localAttachments:[{attachment_index:0,path:file,confirmed_shareable:true,expected_sha256:'0'.repeat(64)}]}),/EXPECTED_HASH/);
  await assert.rejects(unpackHandoff(join(root,'mismatch')));
}finally{await rm(root,{recursive:true,force:true});}
console.log('PASS: separate evidence/audit, lossless chunk package, exact user-selected attachment bytes and missing ledger, tamper/interruption/no overwrite gates');
