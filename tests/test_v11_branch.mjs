import assert from 'node:assert/strict';
import {collectApiConversation} from '../extension/session-api.js';
const id='12345678-1234-1234-1234-123456789abc',path='/c/'+id,origin='https://chatgpt.com';
globalThis.location={origin,pathname:path};
const msg=(id,role)=>({id,author:{role},recipient:'all',content:{content_type:'text',parts:[id]}});
let anchor=[undefined,'a','a'],interrupt=false,calls=0;
const respond=(u,data)=>{const r=new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});Object.defineProperty(r,'url',{value:u});return r;};
globalThis.fetch=async u=>{
  calls++;if(u.endsWith('/api/auth/session'))return respond(u,{accessToken:'SYNTHETIC_TOKEN_ONLY'});
  const n=Number(new URL(u).searchParams.get('before')??0);
  if(interrupt&&n===1)throw Error('synthetic disconnect');
  return respond(u,{conversation_id:id,...(anchor[n]===undefined?{}:{current_node:anchor[n]}),messages:[msg(['a','u2','u1'][n],n===0?'assistant':'user')],page_info:{has_previous_page:n<2,has_next_page:n>0,start_cursor:String(n+1)}});
};
let r=await collectApiConversation(path);assert(!r.failure);assert.equal(r.branch_evidence.anchor_status,'partially_supplied');assert.equal(r.branch_evidence.anchor_pages_observed,2);assert.equal(r.branch_evidence.visible_anchor_id,'a');
anchor=[undefined,'a','other'];r=await collectApiConversation(path);assert.equal(r.failure.code,'API_CONVERSATION_CHANGED');
anchor=['nonpublic_anchor','nonpublic_anchor','nonpublic_anchor'];r=await collectApiConversation(path);assert(!r.failure);assert.equal(r.branch_evidence.anchor_status,'consistent_on_all_pages');assert.equal(r.branch_evidence.visible_anchor_id,null);assert(!JSON.stringify(r).includes('nonpublic_anchor'));
anchor=['a','a','a'];interrupt=true;calls=0;r=await collectApiConversation(path);assert.equal(r.failure.code,'API_REQUEST_FAILED');assert.equal(calls,3);assert(!r.messages);
interrupt=false;calls=0;r=await collectApiConversation(path);assert(!r.failure);assert.equal(calls,4);assert.deepEqual(r.messages.map(m=>m.id),['u1','u2','a']);
console.log('PASS: missing first anchor, later branch change, nonpublic anchor excluded, interrupted capture fails closed and manual retry from scratch');
