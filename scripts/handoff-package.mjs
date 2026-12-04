// Offline, local only; package and verify a v1 snapshot without duplicating bodies.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {join} from 'node:path';
import {verifyHandoff} from '../extension/handoff.js';
import {buildEvidenceIndex,buildContinuation,handoffStats,verifyDigest} from '../extension/handoff-v11.js';
const sections={index:'message_index.json',references:'references.json',attachments:'attachments.json',tool_records:'tool_records.jsonl',supplements:'supplements.json',record_audit:'audit.json'};
const json=x=>JSON.stringify(x)+'\n';
const sha=b=>createHash('sha256').update(b).digest('hex');
const utf8=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const parse=b=>JSON.parse(utf8(b));
const parseLines=b=>utf8(b).split('\n').filter(Boolean).map(s=>JSON.parse(s));
const safeName=s=>typeof s==='string'&&/^(?:[a-z][a-z0-9_]*\.jsonl?|messages-\d+\.jsonl|attachment-\d+\.bin)$/.test(s);
async function regular(path){const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink())throw Error('PACKAGE_NOT_REGULAR_FILE');return st;}
async function hashFile(path){
  await regular(path);
  const h=createHash('sha256');let size=0;
  for await(const chunk of createReadStream(path)){size+=chunk.length;h.update(chunk);}
  return {bytes:size,sha256:h.digest('hex')};
}
async function writeAttachment(path,dest){
  await regular(path);
  const h=createHash('sha256');let size=0;
  await pipeline(createReadStream(path),new Transform({transform(chunk,_encoding,done){size+=chunk.length;h.update(chunk);done(null,chunk);}}),createWriteStream(dest,{flags:'wx'}));
  return {bytes:size,sha256:h.digest('hex')};
}
export async function packHandoff(v,dir,{chunkBytes=1024*1024,localAttachments=[]}={}){
  if(!await verifyHandoff(v))throw Error('INVALID_V1_INTEGRITY');
  if(!Number.isSafeInteger(chunkBytes)||chunkBytes<1)throw Error('INVALID_CHUNK_TARGET');
  if(!Array.isArray(localAttachments))throw Error('INVALID_ATTACHMENT_MAP');
  const selected=new Map();
  for(const x of localAttachments){
    if(!x||x.confirmed_shareable!==true||!Number.isSafeInteger(x.attachment_index)||x.attachment_index<0||x.attachment_index>=v.attachments.length||selected.has(x.attachment_index)||typeof x.path!=='string')throw Error('INVALID_ATTACHMENT_MAP');
    selected.set(x.attachment_index,x);
  }
  // Refuse existing output, even if it is an incomplete earlier attempt.
  // manifest.json is written last and acts as the completion marker.
  await mkdir(dir);
  const files=[],locations=[];
  async function save(name,body){
    if(!safeName(name)||files.some(x=>x.path===name))throw Error('PACKAGE_INVALID_NAME');
    const b=Buffer.from(body,'utf8');await writeFile(join(dir,name),b,{flag:'wx'});files.push({path:name,bytes:b.length,sha256:sha(b)});
  }
  let number=0,chunk=[],chunkSize=0;
  async function flush(){
    if(!chunk.length)return;
    const name='messages-'+String(++number).padStart(6,'0')+'.jsonl';
    await save(name,chunk.join(''));chunk=[];chunkSize=0;
  }
  for(const m of v.messages){
    const line=json(m),size=Buffer.byteLength(line);
    if(chunk.length&&chunkSize+size>chunkBytes)await flush();
    locations.push({sequence:m.sequence,id:m.id,sha256_utf8:m.sha256_utf8,path:'messages-'+String(number+1).padStart(6,'0')+'.jsonl',line:chunk.length+1});
    chunk.push(line);chunkSize+=size;
  }
  await flush();
  // Preserve original insertion order and all unknown future top-level fields.
  const sourceMeta=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='messages'||Object.hasOwn(sections,k)?null:x]));
  await save('source_meta.json',json(sourceMeta));
  for(const [key,name] of Object.entries(sections)){
    if(!Object.hasOwn(v,key))throw Error('PACKAGE_REQUIRED_SECTION_MISSING');
    await save(name,key==='tool_records'?v[key].map(json).join(''):json(v[key]));
  }
  await save('message_locations.json',json(locations));
  const evidence=await buildEvidenceIndex(v),continuation=await buildContinuation(v,evidence);
  await save('evidence_index.json',json(evidence));await save('continuation.json',json(continuation));
  const inventory=[];
  for(let i=0;i<v.attachments.length;i++){
    const descriptor=v.attachments[i],selection=selected.get(i);
    if(!selection){
      inventory.push({attachment_index:i,message_sequence:descriptor.message_sequence,status:'not_retrieved',reason:descriptor.reason||'no_verified_platform_bytes_or_user_selected_local_file'});continue;
    }
    const name='attachment-'+String(i+1).padStart(6,'0')+'.bin';
    const info=await writeAttachment(selection.path,join(dir,name));
    // A size match is useful but cannot prove identity of a platform attachment.
    if(Number.isSafeInteger(descriptor.size_bytes)&&descriptor.size_bytes!==info.bytes)throw Error('ATTACHMENT_DECLARED_SIZE_MISMATCH');
    if(selection.expected_sha256!==undefined&&selection.expected_sha256!==info.sha256)throw Error('ATTACHMENT_EXPECTED_HASH_MISMATCH');
    files.push({path:name,...info});
    inventory.push({attachment_index:i,message_sequence:descriptor.message_sequence,status:'user_supplied_local_file',path:name,...info,mime_type:descriptor.mime_type||null,mime_provenance:descriptor.mime_type?'platform_descriptor_not_sniffed':'unknown',platform_identity_verified:false});
  }
  await save('attachment_inventory.json',json(inventory));
  const manifest={schema:'astor.handoff-package.v1.1',source_digest:v.integrity_digest.sha256,stats:handoffStats(v),message_chunks:number,chunk_target_bytes:chunkBytes,files,coverage:{primary_v1:'lossless_reconstruction',tool_records:v.manifest.coverage.tool_records,attachment_bytes:'user_selected_only_no_automatic_platform_download',platform_source_complete:false},notes:['Read continuation.json and evidence_index.json first; open message chunks as needed.','Local attachment bytes are copied exactly and not inspected for arbitrary secrets; user must confirm shareability.','Checksums detect changes, not platform authenticity or completeness.']};
  await writeFile(join(dir,'manifest.json'),json(manifest),{flag:'wx'});
  return {manifest,manifest_sha256:sha(Buffer.from(json(manifest)))};
}
export async function unpackHandoff(dir){
  const manifestPath=join(dir,'manifest.json');await regular(manifestPath);
  const manifestBytes=await readFile(manifestPath),manifest=parse(manifestBytes);
  if(manifest?.schema!=='astor.handoff-package.v1.1'||!Array.isArray(manifest.files)||!Number.isSafeInteger(manifest.message_chunks)||manifest.message_chunks<0)throw Error('PACKAGE_INVALID_MANIFEST');
  const entries=new Map();
  for(const f of manifest.files){
    if(!safeName(f.path)||f.path==='manifest.json'||entries.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<0||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('PACKAGE_INVALID_FILE_ENTRY');
    entries.set(f.path,f);
  }
  const used=new Set();
  async function load(name){
    const f=entries.get(name);if(!f||used.has(name))throw Error('PACKAGE_MISSING_OR_DUPLICATE_FILE');
    const path=join(dir,name);await regular(path);const b=await readFile(path);
    if(b.length!==f.bytes||sha(b)!==f.sha256)throw Error('PACKAGE_FILE_HASH_MISMATCH');
    used.add(name);return b;
  }
  const meta=parse(await load('source_meta.json')),rows=[],locations=[];
  for(let i=1;i<=manifest.message_chunks;i++){
    const name='messages-'+String(i).padStart(6,'0')+'.jsonl',part=parseLines(await load(name));
    if(!part.length)throw Error('PACKAGE_EMPTY_CHUNK');
    for(let j=0;j<part.length;j++){const m=part[j];rows.push(m);locations.push({sequence:m.sequence,id:m.id,sha256_utf8:m.sha256_utf8,path:name,line:j+1});}
  }
  if(JSON.stringify(locations)!==JSON.stringify(parse(await load('message_locations.json'))))throw Error('PACKAGE_LOCATION_MISMATCH');
  const replacements={messages:rows};
  for(const [key,name] of Object.entries(sections)){if(meta[key]!==null)throw Error('PACKAGE_INVALID_META');replacements[key]=key==='tool_records'?parseLines(await load(name)):parse(await load(name));}
  if(meta.messages!==null)throw Error('PACKAGE_INVALID_META');
  const v=Object.fromEntries(Object.entries(meta).map(([k,x])=>[k,Object.hasOwn(replacements,k)?replacements[k]:x]));
  if(!await verifyHandoff(v)||v.integrity_digest.sha256!==manifest.source_digest)throw Error('PACKAGE_SOURCE_MISMATCH');
  const e=parse(await load('evidence_index.json')),c=parse(await load('continuation.json'));
  for(const s of [e,c])if(!await verifyDigest(s)||s.source_digest!==manifest.source_digest)throw Error('PACKAGE_SIDECAR_MISMATCH');
  const inventory=parse(await load('attachment_inventory.json'));
  if(!Array.isArray(inventory)||inventory.length!==v.attachments.length)throw Error('PACKAGE_ATTACHMENT_INVENTORY_MISMATCH');
  for(let i=0;i<inventory.length;i++){
    const row=inventory[i];if(row.attachment_index!==i||row.message_sequence!==v.attachments[i].message_sequence)throw Error('PACKAGE_ATTACHMENT_INVENTORY_MISMATCH');
    if(row.status==='not_retrieved')continue;
    const name='attachment-'+String(i+1).padStart(6,'0')+'.bin',f=entries.get(name);
    if(row.status!=='user_supplied_local_file'||row.platform_identity_verified!==false||row.path!==name||!f||used.has(name)||row.bytes!==f.bytes||row.sha256!==f.sha256)throw Error('PACKAGE_ATTACHMENT_INVENTORY_MISMATCH');
    const info=await hashFile(join(dir,name));if(info.bytes!==f.bytes||info.sha256!==f.sha256)throw Error('PACKAGE_ATTACHMENT_HASH_MISMATCH');used.add(name);
  }
  if(used.size!==entries.size)throw Error('PACKAGE_UNRECOGNIZED_FILE_ENTRY');
  return {handoff:v,manifest,manifest_sha256:sha(manifestBytes),evidence_index:e,continuation:c,attachment_inventory:inventory};
}
