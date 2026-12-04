// Offline CLI. No networking, credentials, or mutation of original exports.
import {readFile,writeFile} from 'node:fs/promises';
import {buildDelta,applyDelta,restoreJsonl,jsonlParts,buildEvidenceIndex,buildContinuation,handoffStats,evidenceJsonlParts,restoreEvidenceJsonl} from '../extension/handoff-v11.js';
import {verifyHandoff} from '../extension/handoff.js';
import {packHandoff,unpackHandoff} from './handoff-package.mjs';
const [cmd,...args]=process.argv.slice(2);
const readJson=async p=>JSON.parse(await readFile(p,'utf8'));
const v1=async p=>{const v=await readJson(p);if(!await verifyHandoff(v))throw Error('INVALID_V1_INTEGRITY');return v;};
const write=async(p,v)=>writeFile(p,JSON.stringify(v)+'\n',{flag:'wx'});
try{
  if(cmd==='pack'&&(args.length===2||args.length===3)){
    const [input,dir,map]=args;
    const result=await packHandoff(await v1(input),dir,{localAttachments:map?await readJson(map):[]});
    console.log(JSON.stringify({status:'PACKED',manifest_sha256:result.manifest_sha256,stats:result.manifest.stats,files:result.manifest.files.length}));
  }else if(cmd==='unpack'&&args.length===2){
    const r=await unpackHandoff(args[0]);await write(args[1],r.handoff);console.log('VERIFIED_AND_RESTORED');
  }else if(cmd==='verify-package'&&args.length===1){
    const r=await unpackHandoff(args[0]);console.log(JSON.stringify({status:'VERIFIED',manifest_sha256:r.manifest_sha256,source_digest:r.manifest.source_digest,message_count:r.handoff.messages.length,platform_source_complete:false}));
  }else if(cmd==='delta'&&args.length===3){
    await write(args[2],await buildDelta(await v1(args[0]),await v1(args[1])));console.log('DELTA_SAVED');
  }else if(cmd==='apply'&&args.length===3){
    await write(args[2],await applyDelta(await v1(args[0]),await readJson(args[1])));console.log('VERIFIED_AND_RESTORED');
  }else if(cmd==='restore-jsonl'&&args.length===2){
    await write(args[1],(await restoreJsonl(await readFile(args[0],'utf8'))).handoff);console.log('VERIFIED_AND_RESTORED');
  }else if(cmd==='jsonl'&&args.length===2){
    await writeFile(args[1],await jsonlParts(await v1(args[0])),{flag:'wx'});console.log('JSONL_SAVED');
  }else if(cmd==='evidence'&&args.length===2){
    await write(args[1],await buildEvidenceIndex(await v1(args[0])));console.log('EVIDENCE_SAVED');
  }else if(cmd==='evidence-jsonl'&&args.length===2){
    await writeFile(args[1],await evidenceJsonlParts(await buildEvidenceIndex(await v1(args[0]))),{flag:'wx'});console.log('EVIDENCE_JSONL_SAVED');
  }else if(cmd==='restore-evidence-jsonl'&&args.length===3){
    await write(args[2],await restoreEvidenceJsonl(await readFile(args[1],'utf8'),await v1(args[0])));console.log('EVIDENCE_JSONL_VERIFIED');
  }else if(cmd==='continuation'&&(args.length===2||args.length===3)){
    await write(args[1],await buildContinuation(await v1(args[0]),null,args[2]?await readJson(args[2]):{}));console.log('CONTINUATION_SAVED');
  }else if(cmd==='stats'&&args.length===1)console.log(JSON.stringify(handoffStats(await v1(args[0]))));
  else{console.error('Usage: handoff-v11.mjs pack <v1.json> <new-dir> [local-attachments-map.json] | unpack <dir> <out.json> | verify-package <dir> | delta <base.json> <target.json> <out.json> | apply <base.json> <delta.json> <out.json> | jsonl <v1.json> <out.jsonl> | restore-jsonl <in.jsonl> <out.json> | evidence <v1.json> <out.json> | evidence-jsonl <v1.json> <out.jsonl> | restore-evidence-jsonl <v1.json> <in.jsonl> <out.json> | continuation <v1.json> <out.json> [options.json] | stats <v1.json>');process.exitCode=2;}
}catch(e){
  // Only known internal error codes, not file paths or private content.
  console.error(/^[A-Z][A-Z_]+$/.test(e?.message||'')?e.message:'LOCAL_HANDOFF_OPERATION_FAILED');
  process.exitCode=1;
}
