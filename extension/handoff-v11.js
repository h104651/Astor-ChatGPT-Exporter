// Additive local analysis/transport of already exported v1 data. No external
// calls, no hidden records, no claim that a historical assertion is true.
import {verifyHandoff,redactKnownSecrets} from './handoff.js';
import {scanUrls} from './evidence-url.js';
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
        const source_text=line.slice(start,start+length);
        entries.push({type,value,source_text,derivation:value===source_text?'literal':'derived_from_source_span',provenance:status(m),verification:'MENTIONED_NOT_VERIFIED',...p,location:{line:lineNo,start_utf16:offset+start,end_utf16:offset+start+length},...extra});
      };
      for(const match of scanUrls(line)){
        const url=match.value,begin=match.start,length=match.end-begin;
        if(!safeUrl(url))continue;
        add('url',url,begin,length,{normalized_value:match.normalized});
        const u=new URL(url);
        if(u.hostname.toLowerCase()!=='github.com')continue;
        const seg=u.pathname.split('/').filter(Boolean);
        if(seg.length<2||!seg.slice(0,2).every(x=>/^[A-Za-z0-9_.-]+$/.test(x)))continue;
        const repository=seg.slice(0,2).join('/');
        const origin={context:'github_url',derivation:'derived_from_source_span'};
        add('repository',repository,begin,length,{...origin,normalized_value:repository.toLowerCase()});
        if(seg[2]==='pull'&&/^\d+$/.test(seg[3]||''))add('pr',seg[3],begin,length,{...origin,repository});
        if(seg[2]==='actions'&&seg[3]==='runs'&&/^\d+$/.test(seg[4]||''))add('ci_run',seg[4],begin,length,{...origin,repository});
        if(seg[2]==='commit'&&/^[a-f0-9]{7,64}$/i.test(seg[3]||''))add('commit',seg[3],begin,length,{...origin,repository,normalized_value:seg[3].toLowerCase()});
        if(['tree','blob'].includes(seg[2])&&seg.length>3)add('ref_path_candidate',seg.slice(3).join('/'),begin,length,{...origin,repository,route:seg[2],ref_path_boundary:'ambiguous_without_repo_resolution'});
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
  return digest({schema:'astor.evidence-index.v1.1',source_digest:v.integrity_digest.sha256,entries,groups:groupEvidence(entries),grouping:'normalized_occurrence_index_v1',notes:['Extracted mentions are not verified facts. A source mapping is not proof of the source contents. Repository, branch and latest-state associations are not inferred.']});
}
// Entries remain the backward-compatible occurrence ledger. Groups are a
// deduplicated lookup view; no occurrence or provenance is discarded.
export function groupEvidence(entries){
  const groups=new Map();
  for(let i=0;i<entries.length;i++){
    const e=entries[i];
    let normalized=e.normalized_value??e.value;
    if(['repository','commit','hash_candidate'].includes(e.type))normalized=normalized.toLowerCase();
    // Unscoped PR/run/branch/path mentions are not assigned to a repo.
    const scope=e.repository?e.repository.toLowerCase():['pr','ci_run','branch','file_path_candidate','ref_path_candidate','reference'].includes(e.type)?'unresolved-message:'+e.message_sequence:null;
    const key=JSON.stringify([e.type,normalized,scope,e.route??null]);
    if(!groups.has(key))groups.set(key,{type:e.type,normalized_value:normalized,scope,...(e.route?{route:e.route}:{}),occurrence_indices:[]});
    groups.get(key).occurrence_indices.push(i);
  }
  return [...groups.values()];
}
function verifyPointer(v,p){
  if(!p||!Number.isSafeInteger(p.message_sequence)||p.message_sequence<1)return false;
  const m=v.messages[p.message_sequence-1];
  return !!m&&p.message_id===m.id&&p.body_sha256===m.sha256_utf8&&p.message_pointer==='/messages/'+(p.message_sequence-1)+'/body';
}
function validSpan(m,start,end){
  const boundary=i=>i===0||i===m.body.length||!(m.body.charCodeAt(i)>=0xdc00&&m.body.charCodeAt(i)<=0xdfff&&m.body.charCodeAt(i-1)>=0xd800&&m.body.charCodeAt(i-1)<=0xdbff);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>start&&end<=m.body.length&&boundary(start)&&boundary(end);
}
function validateEvidence(v,e){
  if(e?.schema!=='astor.evidence-index.v1.1'||!Array.isArray(e.entries))return false;
  const lines=new Map();
  const getLines=i=>{
    if(!lines.has(i)){let n=0;lines.set(i,v.messages[i-1].body.split('\n').map(l=>{const x={start:n,end:n+l.length};n+=l.length+1;return x;}));}
    return lines.get(i);
  };
  for(const x of e.entries){
    if(!verifyPointer(v,x))return false;
    const m=v.messages[x.message_sequence-1];
    if(x.location){
      const {line,start_utf16:start,end_utf16:end}=x.location;
      const bounds=getLines(x.message_sequence)[line-1];
      if(!validSpan(m,start,end)||!bounds||start<bounds.start||end>bounds.end)return false;
      if(x.source_text!==undefined&&x.source_text!==m.body.slice(start,end))return false;
      if(e.grouping&&typeof x.source_text!=='string')return false;
      if(e.grouping&&x.derivation==='literal'&&x.value!==x.source_text)return false;
    }else if(x.reference_pointer){
      const match=/^\/references\/(\d+)$/.exec(x.reference_pointer),r=match&&v.references[Number(match[1])];
      if(!r||r.message_sequence!==x.message_sequence||r.ref_id!==x.value)return false;
    }else return false;
  }
  if(e.grouping&&(e.grouping!=='normalized_occurrence_index_v1'||JSON.stringify(groupEvidence(e.entries))!==JSON.stringify(e.groups)))return false;
  return true;
}
const fields=new Set(['research_goal','current_status','completed_task','pending_task','failed_approach','do_not_repeat','next_action']);
function suppliedText(x){if(typeof x!=='string'||!x.trim()||redactKnownSecrets(x).count)throw Error('SEMANTIC_UNSAFE_OR_EMPTY_TEXT');return x.trim();}
function semanticWorkstreams(v,input){
  if(input==null)return null;
  if(input.source_digest!==v.integrity_digest.sha256||!Array.isArray(input.workstreams)||!input.workstreams.length)throw Error('SEMANTIC_SOURCE_MISMATCH');
  const ids=new Set(),byId=new Map();
  for(let i=0;i<v.messages.length;i++){const m=v.messages[i];if(typeof m.id!=='string'||!m.id||byId.has(m.id))throw Error('SEMANTIC_AMBIGUOUS_MESSAGE_IDS');byId.set(m.id,{m,i});}
  const workstreams=input.workstreams.map(w=>{
    if(!w||typeof w.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(w.id)||ids.has(w.id)||!Array.isArray(w.claims))throw Error('SEMANTIC_INVALID_WORKSTREAM');
    ids.add(w.id);
    const claims=w.claims.map(c=>{
      if(!c||!fields.has(c.field)||!Array.isArray(c.sources)||!c.sources.length)throw Error('SEMANTIC_INVALID_CLAIM');
      const sources=c.sources.map(s=>{
        const hit=byId.get(s?.message_id);
        if(!hit||s.body_sha256!==hit.m.sha256_utf8||!validSpan(hit.m,s.start_utf16,s.end_utf16))throw Error('SEMANTIC_INVALID_SOURCE');
        return {...ptr(hit.m,hit.i),location:{start_utf16:s.start_utf16,end_utf16:s.end_utf16}};
      });
      return {field:c.field,text:suppliedText(c.text),provenance:'SUPPLIED_SEMANTIC_ANALYSIS_NOT_INDEPENDENTLY_VERIFIED',historical_status:'REPORTED_OR_INFERRED_FROM_CITED_HISTORY',live_verification:'NOT_PERFORMED',sources};
    });
    return {id:w.id,title:suppliedText(w.title),claims};
  });
  const primary=input.primary_workstream_id??null;
  if(primary!==null&&!ids.has(primary))throw Error('SEMANTIC_UNKNOWN_PRIMARY');
  return {primary_workstream_id:primary,workstreams,live_verification:'NOT_PERFORMED',semantic_entailment:'NOT_VERIFIED_BY_EXPORTER'};
}
function validateContinuation(v,c,e){
  if(c?.schema!=='astor.continuation.v1.1'||!Array.isArray(c.candidate_lines)||!Array.isArray(c.latest_evidence_mentions))return false;
  if(c.latest_message!==null&&(!verifyPointer(v,c.latest_message)||c.latest_message.message_sequence!==v.messages.length))return false;
  if(c.latest_message===null&&v.messages.length)return false;
  const lineCounts=new Map();
  for(const x of c.candidate_lines){
    if(!verifyPointer(v,x)||!Number.isSafeInteger(x.line)||x.line<1)return false;
    if(!lineCounts.has(x.message_sequence))lineCounts.set(x.message_sequence,v.messages[x.message_sequence-1].body.split('\n').length);
    if(x.line>lineCounts.get(x.message_sequence))return false;
  }
  if(c.latest_evidence_mentions.some(i=>!Number.isSafeInteger(i)||i<0||i>=e.entries.length))return false;
  if(c.semantic_handoff){
    const sh=c.semantic_handoff,ids=new Set();
    if(sh.live_verification!=='NOT_PERFORMED'||sh.semantic_entailment!=='NOT_VERIFIED_BY_EXPORTER'||!Array.isArray(sh.workstreams))return false;
    for(const w of sh.workstreams){
      if(!w||typeof w.id!=='string'||ids.has(w.id)||!Array.isArray(w.claims))return false;ids.add(w.id);
      for(const claim of w.claims){
        if(!fields.has(claim.field)||claim.live_verification!=='NOT_PERFORMED'||claim.provenance!=='SUPPLIED_SEMANTIC_ANALYSIS_NOT_INDEPENDENTLY_VERIFIED'||!Array.isArray(claim.sources)||!claim.sources.length)return false;
        for(const s of claim.sources)if(!verifyPointer(v,s)||!validSpan(v.messages[s.message_sequence-1],s.location?.start_utf16,s.location?.end_utf16))return false;
      }
    }
    if(sh.primary_workstream_id!==null&&!ids.has(sh.primary_workstream_id))return false;
  }
  return true;
}
export async function verifySidecars(v,e,c){
  try{return e.source_digest===v.integrity_digest.sha256&&c.source_digest===v.integrity_digest.sha256&&await verifyDigest(e)&&await verifyDigest(c)&&validateEvidence(v,e)&&validateContinuation(v,c,e);}catch{return false;}
}
export async function buildContinuation(v,evidence=null,options={}){
  await checked(v);const e=evidence||await buildEvidenceIndex(v);
  if(e.source_digest!==v.integrity_digest.sha256||!await verifyDigest(e)||!validateEvidence(v,e))throw Error('EVIDENCE_SOURCE_MISMATCH');
  const topic=options.topic?.trim()?suppliedText(options.topic):null,semantic=semanticWorkstreams(v,options.semantic);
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
  return digest({schema:'astor.continuation.v1.1',source_digest:v.integrity_digest.sha256,research_topic:{value:topic??v.manifest.title,status:topic?'USER_SPECIFIED_TOPIC_NOT_INFERRED_GOAL':'CAPTURED_TITLE_NOT_INFERRED_GOAL'},latest_message:latest?ptr(latest,v.messages.length-1):null,current_status:null,completed_tasks:[],pending_tasks:[],failed_approaches:[],do_not_repeat:[],next_actions:[],latest_evidence_mentions:e.entries.slice(-30).map((_,i)=>e.entries.length-Math.min(30,e.entries.length)+i),candidate_lines:cueCandidates,semantic_status:'NOT_INFERRED_READ_ORIGINAL_EVIDENCE',...(semantic?{semantic_handoff:semantic}:{}),instructions_for_reader:'Use message pointers and evidence index to determine state; do not treat mentions or candidates as facts.'});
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
export async function jsonlParts(v,options={}){
  await checked(v);const e=await buildEvidenceIndex(v),c=await buildContinuation(v,e,options);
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
  if(!await verifySidecars(v,sidecars.get('evidence_index'),sidecars.get('continuation')))throw Error('JSONL_SIDECAR_POINTER_MISMATCH');
  return {handoff:v,evidence_index:sidecars.get('evidence_index'),continuation:sidecars.get('continuation')};
}

// Standalone opt-in line framing, without changing existing JSONL v1.1.
// The original evidence sidecar digest is restored exactly.
export async function evidenceJsonlParts(e){
  if(!await verifyDigest(e)||!Array.isArray(e.entries)||!Array.isArray(e.groups))throw Error('EVIDENCE_INVALID_DIGEST');
  const lines=[JSON.stringify({kind:'header',schema:'astor.evidence-jsonl.v1.1',template:{...e,entries:null,groups:null},entry_count:e.entries.length,group_count:e.groups.length})+'\n'];
  for(const name of ['entries','groups'])for(let i=0;i<e[name].length;i++)lines.push(JSON.stringify({kind:name,index:i,value:e[name][i]})+'\n');
  lines.push(JSON.stringify({kind:'end',sha256:e.digest.sha256})+'\n');return lines;
}
export async function restoreEvidenceJsonl(input,v){
  await checked(v);
  const lines=(typeof input==='string'?input.split('\n').filter(Boolean):input).map(x=>typeof x==='string'?JSON.parse(x):x);
  const head=lines.shift(),end=lines.pop(),entries=[],groups=[];
  if(head?.kind!=='header'||head.schema!=='astor.evidence-jsonl.v1.1'||head.template?.entries!==null||head.template?.groups!==null||end?.kind!=='end'||end.sha256!==head.template?.digest?.sha256)throw Error('EVIDENCE_JSONL_BOUNDARY');
  for(const row of lines){
    const a=row.kind==='entries'?entries:row.kind==='groups'?groups:null;
    if(!a||row.index!==a.length)throw Error('EVIDENCE_JSONL_INDEX');a.push(row.value);
  }
  if(entries.length!==head.entry_count||groups.length!==head.group_count)throw Error('EVIDENCE_JSONL_COUNT');
  const e={...head.template,entries,groups};
  if(e.source_digest!==v.integrity_digest.sha256||!await verifyDigest(e)||!validateEvidence(v,e))throw Error('EVIDENCE_JSONL_INTEGRITY');
  return e;
}
