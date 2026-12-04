import assert from 'node:assert/strict';
import {buildHandoff,verifyHandoff} from '../extension/handoff.js';
import {scanUrls} from '../extension/evidence-url.js';
import {buildEvidenceIndex,buildContinuation,verifySidecars,jsonlParts,restoreJsonl,evidenceJsonlParts,restoreEvidenceJsonl,sha256,buildDelta,applyDelta} from '../extension/handoff-v11.js';
const md='[first](https://github.com/Org/Repo/actions/runs/123)[second](https://github.com/org/repo/pull/4)，https://example.com/wiki/Foo_(bar)。[https://example.com/a](https://example.com/a "title")';
assert.deepEqual(scanUrls(md).map(x=>x.value),['https://github.com/Org/Repo/actions/runs/123','https://github.com/org/repo/pull/4','https://example.com/wiki/Foo_(bar)','https://example.com/a','https://example.com/a']);
assert.deepEqual(scanUrls('([x](https://example.com/a(b(c)d)e)) https://example.com/b）。 [a](<https://example.com/x?q=a(b)> "T")').map(x=>x.value),['https://example.com/a(b(c)d)e','https://example.com/b','https://example.com/x?q=a(b)']);
assert.equal(scanUrls('[x](https://example.com/a\\(b\\))')[0].value,'https://example.com/a(b)');
assert.equal(scanUrls('https://example.com/path[Next](https://example.com/next)').length,2);
assert.equal(scanUrls('https://example.com/a（中文）')[0].value,'https://example.com/a');
const capture=messages=>({title:'Synthetic',source:'same_origin_session_api',url:'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',exported_at:'2026-12-04T00:00:00Z',completeness:'api_active_chain_validated',warnings:[],messages});
const m=(id,role,text)=>({id,role,text});
const v=await buildHandoff(capture([m('u','user','😀 '+md),m('a','assistant','Branch: feat/research\nhttps://github.com/org/repo/actions/runs/123\n下一步')]));
const e=await buildEvidenceIndex(v);
for(const row of e.entries){const source=v.messages[row.message_sequence-1].body.slice(row.location.start_utf16,row.location.end_utf16);assert.equal(row.source_text,source);}
const repo=e.groups.find(x=>x.type==='repository');assert.equal(repo.normalized_value,'org/repo');assert.equal(repo.occurrence_indices.length,3);
const run=e.groups.find(x=>x.type==='ci_run');assert.equal(run.occurrence_indices.length,2);
assert.equal(e.groups.find(x=>x.type==='url'&&x.normalized_value==='https://example.com/a').occurrence_indices.length,2);
const src={message_id:'a',body_sha256:v.messages[1].sha256_utf8,start_utf16:0,end_utf16:6};
const semantic={source_digest:v.integrity_digest.sha256,primary_workstream_id:'main',workstreams:[{id:'main',title:'Research',claims:[{field:'pending_task',text:'Historical research claim',sources:[src]}]},{id:'side',title:'Side discussion',claims:[]}]};
const c=await buildContinuation(v,e,{topic:'Main research',semantic});
assert.equal(c.research_topic.value,'Main research');assert.equal(c.current_status,null);assert.equal(c.semantic_handoff.primary_workstream_id,'main');assert.equal(c.semantic_handoff.workstreams[0].claims[0].live_verification,'NOT_PERFORMED');assert(await verifySidecars(v,e,c));
await assert.rejects(buildContinuation(v,e,{semantic:{...semantic,source_digest:'wrong'}}),/SOURCE_MISMATCH/);
await assert.rejects(buildContinuation(v,e,{semantic:{...semantic,workstreams:[{...semantic.workstreams[0],claims:[{field:'pending_task',text:'x',sources:[{...src,body_sha256:'wrong'}]}]}]}}),/INVALID_SOURCE/);
const lines=await jsonlParts(v,{topic:'Main research',semantic});const restored=await restoreJsonl(lines.join(''));assert.deepEqual(restored.handoff,v);assert.deepEqual(restored.continuation,c);
const dup=lines.slice();dup.splice(2,0,dup[2]);await assert.rejects(restoreJsonl(dup));
const ix=lines.findIndex(x=>x.includes('"kind":"item","name":"messages"'));const wrong=lines.slice();const record=JSON.parse(wrong[ix]);record.index=99;wrong[ix]=JSON.stringify(record);await assert.rejects(restoreJsonl(wrong),/INVALID_ITEM/);
await assert.rejects(restoreJsonl(lines.slice(0,-1)),/BOUNDARY/);
const sideIx=lines.findIndex(x=>x.includes('"kind":"sidecar","name":"evidence_index"'));
const tamper=lines.slice();const side=JSON.parse(tamper[sideIx]);side.value.entries[0].location.start_utf16++;tamper[sideIx]=JSON.stringify(side);await assert.rejects(restoreJsonl(tamper),/INVALID_SIDECAR/);
const {digest,...payload}=side.value;side.value.digest={algorithm:'SHA-256',sha256:await sha256(JSON.stringify(payload))};tamper[sideIx]=JSON.stringify(side);await assert.rejects(restoreJsonl(tamper),/POINTER_MISMATCH/);
const el=await evidenceJsonlParts(e);assert.deepEqual(await restoreEvidenceJsonl(el.join(''),v),e);await assert.rejects(restoreEvidenceJsonl(el.slice(0,-1),v),/BOUNDARY/);
const next=await buildHandoff(capture([m('u','user','😀 '+md),m('regen','assistant','modified branch')]));
assert.deepEqual(await applyDelta(v,await buildDelta(v,next)),next);assert(await verifyHandoff(v));
console.log('PASS: balanced/adjacent Markdown and CJK URL spans, normalized groups, explicit topic/workstreams, source-bound semantic import, legacy primary intact, JSONL duplicate/index/tamper/rehash/truncation refusal and delta rebuild');

assert.equal(scanUrls('[a](<https://example.com/a(b> "title")')[0].value,'https://example.com/a(b');
assert.equal(scanUrls('[a](<https://example.com/a)b> "title")')[0].value,'https://example.com/a)b');
assert.equal(scanUrls('[a](https://example.com/中文，檔案?x[]=1)')[0].value,'https://example.com/中文，檔案?x[]=1');
assert.deepEqual(scanUrls('https://example.com/a,https://example.com/b').map(x=>x.value),['https://example.com/a','https://example.com/b']);
assert.equal(scanUrls('**https://example.com/a**。')[0].value,'https://example.com/a');
assert.equal(scanUrls('https://[::1]/a')[0].value,'https://[::1]/a');
// Recreate legacy (pre-fix) sidecar shape, keeping original v1 framing.
const legacy=structuredClone(e);
delete legacy.groups;delete legacy.grouping;
for(const x of legacy.entries){delete x.source_text;delete x.derivation;delete x.normalized_value;}
delete legacy.digest;legacy.digest={algorithm:'SHA-256',sha256:await sha256(JSON.stringify(legacy))}; // digest field assigned after RHS
const oldLines=lines.slice(),oldRecord=JSON.parse(oldLines[sideIx]);oldRecord.value=legacy;oldLines[sideIx]=JSON.stringify(oldRecord);
assert.deepEqual((await restoreJsonl(oldLines)).handoff,v);
const badSurrogate=structuredClone(semantic);badSurrogate.workstreams[0].claims[0].sources=[{message_id:'u',body_sha256:v.messages[0].sha256_utf8,start_utf16:1,end_utf16:2}];
await assert.rejects(buildContinuation(v,e,{semantic:badSurrogate}),/INVALID_SOURCE/);
console.log('PASS: angle destinations, CJK and bracket query, adjacent bare URLs, emphasis, IPv6, legacy sidecar compatibility, Unicode source boundaries');
