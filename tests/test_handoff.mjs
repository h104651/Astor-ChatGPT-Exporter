import assert from 'node:assert/strict';
import {buildHandoff,verifyHandoff,redactKnownSecrets} from '../extension/handoff.js';
import {prepareExport} from '../extension/clean.js';
import {filename} from '../extension/formats.js';
const raw='## Results\nData [1,2,3]\nCommit abc123\n<Cite ref="turn1search0"/>\n<Cite ref="turn2search1"/>';
const c=prepareExport({title:'Synthetic',url:'https://chatgpt.com/c/synthetic',exported_at:'2026-12-03T00:00:00Z',source:'same_origin_session_api',completeness:'api_active_chain_validated',warnings:[],messages:[
{id:'u',role:'user',created_at:123,text:'Question',markdown:'Question',parts_layout:[{index:0,kind:'text',utf16_length:8},{index:1,kind:'non_text',content_type:'image_asset_pointer'}],attachment_descriptors:[{name:'data.csv',size_bytes:10}]},
{id:'a',role:'assistant',created_at:124,text:raw,markdown:'cleaned',sources:[{id:'turn1search0',url:'https://example.com/source'}]},
{id:'b',role:'assistant',text:'password="synthetic-pass"\\nBearer SYNTHETIC_SECRET_1234',markdown:'cleaned'}
]});
const h=await buildHandoff(c);
assert.equal(h.messages[1].body,raw);assert.equal(h.messages[1].body_status,'unchanged_captured_text');assert.equal(h.messages[1].created_at_unix_seconds,124);assert.equal(h.messages[1].id,'a');assert.equal(h.index[1].message_pointer,'/messages/1');assert.deepEqual(h.index[1].headings,[{line:1,title:'Results'}]);
assert.equal(h.references.find(x=>x.ref_id==='turn1search0').status,'explicit_mapping');assert.equal(h.references.find(x=>x.ref_id==='turn2search1').status,'unresolved');assert.equal(h.attachments.length,2);assert.equal(h.attachments[0].name,'data.csv');assert.equal(h.tool_records.length,0);assert.equal(h.manifest.coverage.tool_records,'not_independently_verified_or_exported');assert.equal(h.manifest.integrity.missing_timestamps,1);assert.equal(h.manifest.integrity.body_redacted_messages,1);assert(!JSON.stringify(h).includes('synthetic-pass'));assert(!JSON.stringify(h).includes('SYNTHETIC_SECRET_1234'));
assert(await verifyHandoff(JSON.parse(JSON.stringify(h))));const changed=structuredClone(h);changed.messages[1].body+='tampered';assert.equal(await verifyHandoff(changed),false);
assert(filename(c,'handoff').endsWith('-handoff.json'));assert.equal(redactKnownSecrets('Commit 0123456789abcdef0123456789abcdef01234567').count,0);
const huge='資料😀'.repeat(700000);const long=await buildHandoff({...c,messages:[{role:'user',id:'large',text:huge,markdown:huge}]});assert.equal(long.messages[0].body,huge);assert(await verifyHandoff(long));
console.log('PASS: original body, index, IDs/times, references/attachments, secret masking, SHA-256 tamper detection, large message without truncation');

assert.equal(redactKnownSecrets('const password = process.env.PASSWORD;').text,'const password = process.env.PASSWORD;');
assert.equal(redactKnownSecrets('password: string').text,'password: string');
assert(!redactKnownSecrets('password="quoted\\\"synthetic-secret"').text.includes('synthetic-secret'));
assert(!redactKnownSecrets('log\\nBearer SYNTHETIC_SECRET_1234').text.includes('SYNTHETIC_SECRET_1234'));
console.log('PASS: escaped authorization log, quoted secret and ordinary code references');

const sourceMismatch=await buildHandoff({...c,messages:[{id:'a',role:'assistant',original_markdown:'wrong projected variant',original_text:'exact captured source',markdown:'wrong',text:'wrong'}]});
assert.equal(sourceMismatch.messages[0].body,'exact captured source');
assert.equal(sourceMismatch.messages[0].body_origin,'api_captured_text');
assert.equal(sourceMismatch.manifest.integrity.original_variant_mismatches,1);
assert.equal(sourceMismatch.index[0].id,'a');
assert(await verifyHandoff(sourceMismatch));
assert.equal(await verifyHandoff(null),false);
console.log('PASS: captured source precedence, indexed ID/time/role, malformed manifest refusal');

const observedAudit={schema:'astor.record-audit.v1',observed_records:4,dispositions:{exported_text:3,unsupported_candidate:1},unsupported_types:{execution_output:1},omissions:[{page_from_latest:1,record_in_page:2,role:'assistant',content_type:'execution_output',category:'execution_result_candidate',reason:'unsupported_public_candidate_visibility_unverified'}]};
const audited=await buildHandoff({...c,record_audit:observedAudit});assert(await verifyHandoff(audited));
const badAudit=await buildHandoff({...c,record_audit:{...observedAudit,observed_records:5}});assert.equal(await verifyHandoff(badAudit),false);
console.log('PASS: record inventory reconciliation, inconsistent count refusal');
