import assert from 'node:assert/strict';
import {collectConversation} from '../extension/collector.js';
const prevLocation=globalThis.location, prevDocument=globalThis.document;
try {
  globalThis.location=new URL('https://example.org/c/test');
  let r=await collectConversation();assert.equal(r.failure.stage,'page_validation');assert.equal(r.failure.code,'COLLECTOR_ERROR');
  globalThis.location=new URL('https://chatgpt.com/c/test');
  globalThis.document={querySelector:()=>null,querySelectorAll:()=>[]};
  r=await collectConversation();assert.equal(r.failure.code,'NO_VISIBLE_MESSAGES');assert.equal(r.failure.stage,'message_discovery');assert.equal(r.failure.diagnostics.role_nodes,0);
  globalThis.document={querySelector:()=>null,querySelectorAll:()=>{throw new TypeError('synthetic private text');}};
  r=await collectConversation();assert.equal(r.failure.code,'TYPE_ERROR');assert(!JSON.stringify(r).includes('synthetic private text'));
  assert.deepEqual(JSON.parse(JSON.stringify(r)),r);
  console.log('PASS: serialized early failure, empty DOM, sanitized runtime errors');
} finally {globalThis.location=prevLocation;globalThis.document=prevDocument;}
