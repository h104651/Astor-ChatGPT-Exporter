import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {collectApiConversation} from '../extension/session-api.js';
const id='12345678-1234-1234-1234-123456789abc',path='/c/'+id,url='https://chatgpt.com/backend-api/conversation/'+id;
const origin='https://chatgpt.com';
const maxBytes=32*1024*1024;
const msg=(role,text)=>({author:{role},recipient:'all',channel:'final',content:{content_type:'text',parts:[text]}});
const n=5000;
const mapping={root:{parent:null,message:null}};
for(let i=0;i<n;i++)mapping['m'+i]={parent:i?'m'+(i-1):'root',message:msg(i%2?'assistant':'user',`測試 ${i} — code\n  const x = ${i};`)};
const data={conversation_id:id,title:'Long synthetic',current_node:'m'+(n-1),mapping};
const response=(body,opts={})=>{const r=new Response(body,{headers:{'content-type':'application/json',...opts.headers}});Object.defineProperty(r,'url',{value:url});return r;};
globalThis.location={origin,pathname:path};
let calls=0;
globalThis.fetch=async()=>{calls++;return response(JSON.stringify(data));};
const start=performance.now();const result=await collectApiConversation(path);const ms=performance.now()-start;
assert.equal(calls,1);assert.equal(result.messages.length,n);assert.deepEqual(result.messages.map(m=>m.id),Array.from({length:n},(_,i)=>'m'+i));assert.equal(result.messages[n-1].markdown,`測試 ${n-1} — code\n  const x = ${n-1};`);
console.log(`PASS: ${n} synthetic messages, one mocked request, ${ms.toFixed(1)} ms local decode and validation (not live latency)`);
// Real streamed UTF-8 split at byte boundaries, including multibyte Chinese.
const tiny={conversation_id:id,current_node:'a',mapping:{r:{parent:null,message:null},u:{parent:'r',message:msg('user','繁體中文')},a:{parent:'u',message:msg('assistant','測試😀')}}};
const bytes=new TextEncoder().encode(JSON.stringify(tiny));
globalThis.fetch=async()=>response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}}));
assert.equal((await collectApiConversation(path)).messages[1].markdown,'測試😀');
globalThis.fetch=async()=>response('{}',{headers:{'content-length':String(maxBytes+1)}});
assert.equal((await collectApiConversation(path)).failure.code,'API_RESPONSE_LIMIT');
globalThis.fetch=async()=>response(new ReadableStream({start(c){c.enqueue(new Uint8Array(maxBytes+1));c.close();}}));
assert.equal((await collectApiConversation(path)).failure.code,'API_RESPONSE_LIMIT');
globalThis.fetch=async()=>response(Uint8Array.of(0xff));
assert.equal((await collectApiConversation(path)).failure.code,'API_DECODE_ERROR');
globalThis.fetch=async()=>response(new ReadableStream({start(c){c.error(new Error('synthetic private text'));}}));
const broken=await collectApiConversation(path);assert.equal(broken.failure.code,'API_DECODE_ERROR');assert(!JSON.stringify(broken).includes('synthetic private text'));
globalThis.fetch=async()=>{globalThis.location.pathname='/c/other';return response(JSON.stringify(tiny));};
assert.equal((await collectApiConversation(path)).failure.code,'API_NAVIGATION_CHANGED');globalThis.location.pathname=path;
// Simulate the timeout firing without spending 20 seconds; ensure abort is wired to the request.
const nativeTimer=globalThis.setTimeout;let capturedDelay;
globalThis.setTimeout=(fn,ms)=>{capturedDelay=ms;return nativeTimer(fn,0);};
globalThis.fetch=async(_u,o)=>new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(new Error('synthetic abort')),{once:true}));
try{assert.equal((await collectApiConversation(path)).failure.code,'API_TIMEOUT_OR_LIMIT');assert.equal(capturedDelay,20000);}finally{globalThis.setTimeout=nativeTimer;}
console.log('PASS: split UTF-8 stream, declared and streamed size cap, invalid UTF-8, interrupted stream, navigation change, timeout wiring');
