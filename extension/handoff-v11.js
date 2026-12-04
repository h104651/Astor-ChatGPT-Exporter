// Additive local analysis/transport of already exported v1 data. No external
// calls, no hidden records, no claim that a historical assertion is true.
import {verifyHandoff,redactKnownSecrets} from './handoff.js';
const enc=new TextEncoder();
export const bytes=s=>enc.encode(s).byteLength;
export const sha256=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const own=(o,k)=>Object.hasOwn(o,k);
const digest=async payload=>({...payload,digest:{algorithm:'SHA-256',sha256:await sha256(JSON.stringify(payload))}});
export const verifyDigest=async value=>{try{const {digest:d,...p}=value;return d?.algorithm==='SHA-256'&&d.sha256===await sha256(JSON.stringify(p));}catch{return false;}};
async function checked(v){if(!await verifyHandoff(v))throw Error('INVALID_V1_INTEGRITY');return v;}
const ptr=(m,i)=>({message_sequence:i+1,message_id:m.id,body_sha256:m.sha256_utf8,message_pointer:'/messages/'+i+'/body'});
function safeUrl(s){try{const u=new URL(s);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!redactKnownSecrets(s).count;}catch{return false;}}
function status(m){return m.role==='user'?'USER_REPORTED':m.role==='assistant'?'ASSISTANT_REPORTED':'UNVERIFIED';}
export async function buildEvidenceIndex(v){
  await checked(v);
  const entries=[];
  for(let i=0;i<v.messages.length;i++){
    const m=v.messages[i],p=ptr(m,i);let offset=0,lineNo=0;
    for(const line of m.body.split('\n')){
      lineNo++;const seen=new Set();
      const add=(type,value,start,length,extra={})=>{
        if(!value||redactKnownSecrets(value).count)return;
        const key=JSON.stringify([type,value,start,length]);if(seen.has(key))return;seen.add(key);
        entries.push({type,value,provenance:status(m),verification:'MENTIONED_NOT_VERIFIED',...p,location:{line:lineNo,start_utf16:offset+start,end_utf16:offset+start+length},...extra});
      };
      for(const match of line.matchAll(/https?:\/\/[^\s<>"'\x60]+/gi)){
        let url=match[0].replace(/[.,;，。；、）】]+$/u,'');
        while(url.endsWith(')')&&(url.match(/\)/g)||[]).length>(url.match(/\(/g)||[]).length)url=url.slice(0,-1);
        if(!safeUrl(url))continue;
        add('url',url,match.index,url.length);
        const u=new URL(url);
        if(u.hostname.toLowerCase()!=='github.com')continue;
        const seg=u.pathname.split('/').filter(Boolean);
        if(seg.length<2||!seg.slice(0,2).every(x=>/^[A-Za-z0-9_.-]+$/.test(x)))continue;
        const repository=seg.slice(0,2).join('/');
        add('repository',repository,match.index,url.length,{context:'github_url'});
        if(seg[2]==='pull'&&/^\d+$/.test(seg[3]||''))add('pr',seg[3],match.index,url.length,{repository});
        if(seg[2]==='actions'&&seg[3]==='runs'&&/^\d+$/.test(seg[4]||''))add('ci_run',seg[4],match.index,url.length,{repository});
        if(seg[2]==='commit'&&/^[a-f0-9]{7,64}$/i.test(seg[3]||''))add('commit',seg[3],match.index,url.length,{repository});
        if(seg[2]==='tree'&&seg.length>3)add('ref_path_candidate',seg.slice(3).join('/'),match.index,url.length,{repository});
      }
      // Explicit contextual labels only; no inferred "latest" or execution.
      const patterns=[
        ['repository',/\b(?:repository|repo)\s*[:：=]\s*[\x60*]*([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/gi],
        ['branch',/(?:\bbranch|分支)\s*[:：=]\s*[\x60*]*([A-Za-z0-9_.\/-]+)/gi],
        ['branch',/分支\s*[:：=]?\s*\x60([A-Za-z0-9_.\/-]+)\x60/g],
        ['commit',/\b(?:commit(?:\s+sha)?|head)\s*[:：=]?\s*[\x60*]*([a-f0-9]{7,64})\b/gi],
        ['hash_candidate',/\b([a-f0-9]{64}|[a-f0-9]{40})\b/gi],
        ['pr',/\bPR\s*#\s*(\d+)\b/gi],
        ['ci_run',/\b(?:CI\s*Run(?:\s*ID)?|run_id|workflow\s+run)\s*[:：=]?\s*[\x60*]*(\d+)\b/gi],
        ['test_result_mention',/\b(PASS(?:ED)?|FAIL(?:ED)?|\d+\s+passed(?:,\s*\d+\s+failed)?)\b/gi],
        ['version_mention',/\b(v\d+\.\d+(?:\.\d+)?(?:[+-][A-Za-z0-9.-]+)?)\b/gi],
        ['file_path_candidate',/\x60((?:[A-Za-z]:[\\/]|\.{1,2}[\\/]|\/)?[A-Za-z0-9_.-]+(?:[\\/][A-Za-z0-9_. -]+)+\.[A-Za-z0-9_-]{1,12})\x60/g]
      ];
      for(const [type,re] of patterns)for(const match of line.matchAll(re)){
        const val=match[1],start=match.index+match[0].lastIndexOf(val);add(type,val,start,val.length);
      }
      offset+=line.length+1;
    }
  }
  for(let i=0;i<(v.references||[]).length;i++){
    const r=v.references[i],m=v.messages[r.message_sequence-1];
    if(!m)continue;
    entries.push({type:'reference',value:r.ref_id,provenance:'CAPTURED_REFERENCE_DESCRIPTOR',verification:r.status==='explicit_mapping'?'MAPPING_OBSERVED_NOT_SOURCE_VERIFIED':'UNRESOLVED_OR_AMBIGUOUS',...ptr(m,r.message_sequence-1),reference_pointer:'/references/'+i});
  }
  return digest({schema:'astor.evidence-index.v1.1',source_digest:v.integrity_digest.sha256,entries,notes:['Extracted mentions are not verified facts. A source mapping is not proof of the source contents. Repository, branch and latest-state associations are not inferred.']});
}
export async function buildContinuation(v,evidence=null){
  await checked(v);const e=evidence||await buildEvidenceIndex(v);
  if(e.source_digest!==v.integrity_digest.sha256||!await verifyDigest(e))throw Error('EVIDENCE_SOURCE_MISMATCH');
  const latest=v.messages.length?v.messages[v.messages.length-1]:null;
  const cueCandidates=[];
  for(let i=0;i<v.messages.length;i++){
    const m=v.messages[i];let lineNo=0;
    for(const line of m.body.split('\n')){
      lineNo++;
      if(/^\s*(?:#{1,6}\s+|[-*]\s+|\d+[.)]\s+)?(?:\*\*)?(?:下一步|尚未完成|未完成|已完成|待辦|禁止重工|失敗原因|驗收|next steps?|pending|completed|blocked|do not repeat|failure)/iu.test(line)){
        cueCandidates.push({...ptr(m,i),line:lineNo,status:'LEXICAL_CANDIDATE_NOT_INTERPRETED'});
      }
    }
  }
  // No inferred project state. A fresh AI fills semantic fields with citations.
  return digest({schema:'astor.continuation.v1.1',source_digest:v.integrity_digest.sha256,research_topic:{value:v.manifest.title,status:'CAPTURED_TITLE_NOT_INFERRED_GOAL'},latest_message:latest?ptr(latest,v.messages.length-1):null,current_status:null,completed_tasks:[],pending_tasks:[],failed_approaches:[],do_not_repeat:[],next_actions:[],latest_evidence_mentions:e.entries.slice(-30).map((_,i)=>e.entries.length-Math.min(30,e.entries.length)+i),candidate_lines:cueCandidates,semantic_status:'NOT_INFERRED_READ_ORIGINAL_EVIDENCE',instructions_for_reader:'Use message pointers and evidence index to determine state; do not treat mentions or candidates as facts.'});
}
export function handoffStats(v){
  let bodyBytes=0,ascii=0,nonAscii=0;
  for(const m of v.messages){bodyBytes+=bytes(m.body);for(const ch of m.body){if(ch.codePointAt(0)<128)ascii++;else nonAscii++;}}
  return {message_count:v.messages.length,body_utf8_bytes:bodyBytes,estimated_body_tokens:Math.ceil(ascii/4+nonAscii*1.5),token_estimate_method:'heuristic ASCII code points / 4 + non-ASCII code points * 1.5; not model tokenizer; excludes metadata'};
}
function identity(v){
  const m=v.manifest;
  if(m.source!=='same_origin_session_api'||m.branch_scope!=='active_branch_only'||m.capture_structure!=='api_active_chain_validated')throw Error('DELTA_REQUIRES_VALIDATED_API_CAPTURE');
  const url=new URL(m.source_url);
  const match=/\/c\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/?$/i.exec(url.pathname);
  if(url.origin!=='https://chatgpt.com'||!match||url.username||url.password||url.search||url.hash)throw Error('DELTA_IDENTITY_UNVERIFIED');
  return match[1].toLowerCase();
}
function byId(v){
  const map=new Map();
  for(const m of v.messages){if(typeof m.id!=='string'||!m.id||map.has(m.id)||!['user','assistant'].includes(m.role))throw Error('DELTA_MISSING_OR_DUPLICATE_IDS');map.set(m.id,m);}
  return map;
}
export async function buildDelta(base,target){
  await checked(base);await checked(target);
  if(identity(base)!==identity(target))throw Error('DELTA_CONVERSATION_MISMATCH');
  const old=byId(base),now=byId(target),ops=[];
  const counts={unchanged:0,added:0,modified_body:0,metadata_or_order_changed:0,removed_from_active_branch:0};
  for(const row of target.messages){
    const prev=old.get(row.id);
    if(!prev){counts.added++;ops.push({kind:'new',row});}
    else if(prev.sha256_utf8!==row.sha256_utf8||prev.body!==row.body){counts.modified_body++;ops.push({kind:'modified',row});}
    else if(JSON.stringify(prev)===JSON.stringify(row)){counts.unchanged++;ops.push({kind:'reuse_row',id:row.id});}
    else {counts.metadata_or_order_changed++;ops.push({kind:'reuse_body',row:{...row,body:null}});}
  }
  const removed=[...old.keys()].filter(id=>!now.has(id));counts.removed_from_active_branch=removed.length;
  const prefix=base.messages.length<=target.messages.length&&base.messages.every((m,i)=>m.id===target.messages[i].id&&m.sha256_utf8===target.messages[i].sha256_utf8);
  return digest({schema:'astor.handoff-delta.v1.1',conversation_id:identity(target),base_digest:base.integrity_digest.sha256,target_digest:target.integrity_digest.sha256,transition:prefix?'same_body_prefix_or_append':'active_snapshot_changed_cause_unverified',counts,removed_from_active_branch:removed,target_template:{...target,messages:null},operations:ops});
}
export async function applyDelta(base,delta){
  await checked(base);
  if(delta?.schema!=='astor.handoff-delta.v1.1'||!await verifyDigest(delta)||delta.base_digest!==base.integrity_digest.sha256||identity(base)!==delta.conversation_id)throw Error('DELTA_BASE_OR_DIGEST_MISMATCH');
  const old=byId(base),rows=[];
  for(const op of delta.operations){
    if(op.kind==='reuse_row'){if(!old.has(op.id))throw Error('DELTA_UNKNOWN_ID');rows.push(old.get(op.id));}
    else if(op.kind==='reuse_body'){const prev=old.get(op.row.id);if(!prev||prev.sha256_utf8!==op.row.sha256_utf8||op.row.body!==null)throw Error('DELTA_BODY_MISMATCH');rows.push({...op.row,body:prev.body});}
    else if(op.kind==='new'||op.kind==='modified')rows.push(op.row);
    else throw Error('DELTA_INVALID_OPERATION');
  }
  const target={...delta.target_template,messages:rows};
  await checked(target);byId(target);
  if(identity(target)!==delta.conversation_id||target.integrity_digest.sha256!==delta.target_digest)throw Error('DELTA_TARGET_MISMATCH');
  return target;
}
// JSONL is lossless framing of v1, not a new primary representation. Sidecars
// have separate digests; section order and object property order are retained.
export async function jsonlParts(v){
  await checked(v);const e=await buildEvidenceIndex(v),c=await buildContinuation(v,e);
  const lines=[JSON.stringify({kind:'header',schema:'astor.handoff-jsonl.v1.1',source_digest:v.integrity_digest.sha256,keys:Object.keys(v)})+'\n'];
  for(const [name,value] of Object.entries(v)){
    if(Array.isArray(value)){
      lines.push(JSON.stringify({kind:'section',name,count:value.length})+'\n');
      for(let index=0;index<value.length;index++)lines.push(JSON.stringify({kind:'item',name,index,value:value[index]})+'\n');
    }else lines.push(JSON.stringify({kind:'value',name,value})+'\n');
  }
  lines.push(JSON.stringify({kind:'sidecar',name:'evidence_index',value:e})+'\n',JSON.stringify({kind:'sidecar',name:'continuation',value:c})+'\n',JSON.stringify({kind:'end',source_digest:v.integrity_digest.sha256})+'\n');
  return lines;
}
export async function restoreJsonl(input){
  const lines=typeof input==='string'?input.split('\n').filter(s=>s.length):input;
  const records=lines.map(s=>typeof s==='string'?JSON.parse(s):s);
  const head=records.shift(),end=records.pop();
  if(head?.schema!=='astor.handoff-jsonl.v1.1'||head.kind!=='header'||end?.kind!=='end'||end.source_digest!==head.source_digest||!Array.isArray(head.keys)||new Set(head.keys).size!==head.keys.length)throw Error('JSONL_INVALID_BOUNDARY');
  const fields=new Map(),sidecars=new Map(),counts=new Map();
  for(const r of records){
    if(r.kind==='sidecar'){if(!['evidence_index','continuation'].includes(r.name)||sidecars.has(r.name)||!await verifyDigest(r.value)||r.value.source_digest!==head.source_digest)throw Error('JSONL_INVALID_SIDECAR');sidecars.set(r.name,r.value);continue;}
    if(!head.keys.includes(r.name))throw Error('JSONL_UNKNOWN_SECTION');
    if(r.kind==='section'||r.kind==='value'){
      if(fields.has(r.name))throw Error('JSONL_DUPLICATE_SECTION');
      if(r.kind==='section'){if(!Number.isSafeInteger(r.count)||r.count<0)throw Error('JSONL_INVALID_COUNT');counts.set(r.name,r.count);fields.set(r.name,[]);}
      else fields.set(r.name,r.value);
    }else if(r.kind==='item'){
      const a=fields.get(r.name);if(!counts.has(r.name)||!Array.isArray(a)||r.index!==a.length||a.length>=counts.get(r.name))throw Error('JSONL_INVALID_ITEM');a.push(r.value);
    }else throw Error('JSONL_UNKNOWN_RECORD');
  }
  if(fields.size!==head.keys.length||[...counts].some(([k,n])=>fields.get(k).length!==n)||!sidecars.has('evidence_index')||!sidecars.has('continuation'))throw Error('JSONL_INCOMPLETE');
  const v=Object.fromEntries(head.keys.map(k=>[k,fields.get(k)]));await checked(v);
  if(v.integrity_digest.sha256!==head.source_digest)throw Error('JSONL_SOURCE_MISMATCH');
  return {handoff:v,evidence_index:sidecars.get('evidence_index'),continuation:sidecars.get('continuation')};
}
