import assert from 'node:assert/strict';
import {collectApiConversation} from '../extension/session-api.js';
const id='12345678-1234-1234-1234-123456789abc',path='/c/'+id,origin='https://chatgpt.com',MiB=1024*1024;
globalThis.location={origin,pathname:path};
const response=(u,body,headers={},status=200)=>{const r=new Response(body,{status,headers:{'content-type':'application/json',...headers}});Object.defineProperty(r,'url',{value:u});return r;};
const session=u=>response(u,JSON.stringify({accessToken:'SYNTHETIC_ONLY'}));
const msg=(i,extra={})=>({id:'m'+i,author:{role:i%2?'assistant':'user'},recipient:'all',content:{content_type:'text',parts:['message '+i]},...extra});
const page=(i,n,padding='')=>JSON.stringify({conversation_id:id,current_node:'fixed',messages:[msg(2*i,{metadata:{irrelevant:padding}}),msg(2*i+1)],page_info:{has_previous_page:i>0,has_next_page:i<n-1,start_cursor:String(i-1)}});
let calls=[],discarded='x'.repeat(12*MiB);
globalThis.fetch=async u=>{
  if(u.endsWith('/api/auth/session'))return session(u);
  const q=new URL(u).searchParams;calls.push([q.get('before'),q.get('num_turns')]);
  const i=Number(q.get('before')??5);return response(u,page(i,6,discarded));
};
let r=await collectApiConversation(path);
assert(!r.failure,JSON.stringify(r.failure));assert.equal(r.messages.length,12);assert.equal(r.api.pages,6);assert(r.api.received_bytes>64*MiB);assert(r.api.largest_page_bytes>12*MiB);assert.equal(calls.length,6);assert(!JSON.stringify(r).includes(discarded));
assert.deepEqual(r.messages.map(m=>m.id),Array.from({length:12},(_,i)=>'m'+i));
console.log('PASS: >72 MiB real decoded aggregate response bytes, six pages, metadata omitted, no fixed aggregate cap');
discarded='';calls=[];
globalThis.fetch=async u=>{
  if(u.endsWith('/api/auth/session'))return session(u);
  const q=new URL(u).searchParams,turns=Number(q.get('num_turns')),cursor=q.get('before');calls.push([cursor,turns]);
  if(turns>25)return response(u,'{}',{'content-length':String(40*MiB)});
  if(cursor===null)return response(u,page(1,2));
  return response(u,page(0,2));
};
r=await collectApiConversation(path);assert(!r.failure);assert.deepEqual(calls,[[null,100],[null,50],[null,25],['0',25]]);assert.equal(r.api.size_adjustments,2);assert.equal(r.api.pages,2);
calls=[];
globalThis.fetch=async u=>{
  if(u.endsWith('/api/auth/session'))return session(u);
  const q=new URL(u).searchParams,turns=Number(q.get('num_turns')),cursor=q.get('before');calls.push([cursor,turns]);
  if(cursor!==null&&turns>50)return response(u,new Uint8Array(32*MiB+1));
  return response(u,page(Number(cursor??1),2));
};
r=await collectApiConversation(path);assert(!r.failure,JSON.stringify(r.failure));assert.deepEqual(calls,[[null,100],['0',100],['0',50]]);assert.equal(r.api.pages,2);
console.log('PASS: declared and streamed page oversize recovery at same cursor, no re-fetch accepted pages');
globalThis.fetch=async u=>{
 if(u.endsWith('/api/auth/session'))return session(u);
 const q=new URL(u).searchParams;return response(u,page(Number(q.get('before')??104),105));
};
r=await collectApiConversation(path);assert(!r.failure);assert.equal(r.api.pages,105);assert.equal(r.messages.length,210);
console.log('PASS: 105 pages, no fixed page count cap');
let requests=0;
globalThis.fetch=async u=>{requests++;if(u.endsWith('/api/auth/session'))return session(u);return response(u,'{}',{},429);};
r=await collectApiConversation(path);assert.equal(r.failure.code,'API_RATE_LIMITED');assert.equal(requests,2);
console.log('PASS: no auth/rate limit retry; failure diagnostics are content-free');
