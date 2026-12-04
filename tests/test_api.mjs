import assert from 'node:assert/strict';
import {collectApiConversation} from '../extension/session-api.js';
const id='12345678-1234-1234-1234-123456789abc',path='/c/'+id,origin='https://chatgpt.com';
const sentinel='SYNTHETIC_CREDENTIAL_NOT_REAL';
const msg=(id,role,text,extra={})=>({id,author:{role},recipient:'all',content:{content_type:'text',parts:[text]},...extra});
const flat=(messages,older=false,newer=false,cursor='cursor-a')=>({conversation_id:id,title:'Synthetic',current_node:'a',messages,page_info:{has_previous_page:older,has_next_page:newer,start_cursor:cursor}});
const older=()=>flat([msg('u','user','繁體中文'),msg('h','assistant','PRIVATE_HIDDEN',{metadata:{is_visually_hidden_from_conversation:true}})],false,true);
const newer=()=>flat([msg('t','assistant','PRIVATE_REASONING',{channel:'analysis'}),msg('a','assistant','回答 😀')],true,false);
let calls=[],handler;
const respond=(u,data,status=200,extra={})=>{const r=new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json',...extra.headers}});Object.defineProperties(r,{url:{value:extra.url||u},redirected:{value:!!extra.redirected}});return r;};
globalThis.location={origin,pathname:path};
globalThis.fetch=async(u,o)=>{
  calls.push({u,o});assert.equal(new URL(u).origin,origin);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.mode,'same-origin');
  if(u.endsWith('/api/auth/session')){assert(!('Authorization' in o.headers));return respond(u,{accessToken:sentinel,user:{email:'PRIVATE_PROFILE'}});}
  assert.equal(o.headers.Authorization,'Bearer '+sentinel);return handler(u,o);
};
const run=async()=>{calls=[];return collectApiConversation(path);};
handler=u=>respond(u,u.includes('&before=')?older():newer());
let r=await run();assert.deepEqual(r.messages.map(m=>m.id),['u','a']);assert.equal(r.api.pages,2);assert.equal(r.api.requests,3);assert(!/PRIVATE_|SYNTHETIC_CREDENTIAL/.test(JSON.stringify(r)));assert.equal(calls.length,3);
const legacy={conversation_id:id,current_node:'a',mapping:{root:{parent:null,message:null},u:{parent:'root',message:msg('u','user','u')},a:{parent:'u',message:msg('a','assistant','a')},old:{parent:'u',message:msg('old','assistant','OLD_BRANCH')}}};
handler=u=>u.includes('/conversations/')?respond(u,{},404):respond(u,legacy);
r=await run();assert.equal(r.api.mode,'legacy_mapping');assert.equal(r.messages.length,2);assert(!JSON.stringify(r).includes('OLD_BRANCH'));assert.equal(calls.length,3);
for(const status of [401,403,429]){handler=u=>respond(u,{},status);r=await run();assert.equal(calls.length,2);assert(r.failure);}
handler=u=>respond(u,u.includes('&before=')?flat([msg('a','assistant','same')],false,true):newer());assert.equal((await run()).failure.code,'API_DUPLICATE_OR_INVALID_MESSAGE');
handler=u=>respond(u,u.includes('&before=')?flat([msg('u','user','u')],true,true):newer());assert.equal((await run()).failure.code,'API_PAGINATION_LIMIT_OR_LOOP');
handler=u=>respond(u,u.includes('&before=')?{...older(),conversation_id:'wrong'}:newer());assert.equal((await run()).failure.code,'API_CONVERSATION_MISMATCH');
handler=u=>u.includes('&before=')?respond(u,{},404):respond(u,newer());assert.equal((await run()).failure.code,'API_HTTP_404');assert.equal(calls.length,3);
handler=u=>respond(u,newer(),200,{url:'https://example.org/'});assert.equal((await run()).failure.code,'API_ORIGIN_MISMATCH');
handler=u=>respond(u,flat([msg('u','user','u'),msg('a','assistant',sentinel)]));assert.equal((await run()).failure.code,'API_SENSITIVE_OUTPUT');
handler=u=>respond(u,flat([msg('u','user','u'),msg('a','assistant','a')],false,true));assert.equal((await run()).failure.code,'API_PARTIAL_RESPONSE');
const original=globalThis.fetch;
globalThis.fetch=async(u,o)=>{calls.push({u,o});return respond(u,{});};
assert.equal((await run()).failure.code,'API_SESSION_UNAVAILABLE');assert.equal(calls.length,1);
globalThis.fetch=original;
globalThis.location={origin:'https://example.org',pathname:path};assert.equal((await run()).failure.code,'API_UNSUPPORTED_PAGE');assert.equal(calls.length,0);
console.log('PASS: authenticated pagination, legacy fallback, auth/rate-limit stop, cursor loop, duplicate, mismatch, partial page, redirect, secret filtering');
