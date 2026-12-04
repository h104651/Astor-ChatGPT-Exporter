import assert from 'node:assert/strict';
import {collectApiConversation} from '../extension/session-api.js';
const id='12345678-1234-1234-1234-123456789abc',path='/c/'+id,origin='https://chatgpt.com';
globalThis.location={origin,pathname:path};
const sentinel='SYNTHETIC_AUTH_ONLY';
const data={conversation_id:id,messages:[
 {id:'u',author:{role:'user'},content:{content_type:'multimodal_text',parts:['Question',{kind:'image',private:'PRIVATE_OBJECT'}]}},
 {id:'skip',author:{role:'assistant'},recipient:'all',content:{content_type:'unsupported',text:'PRIVATE_UNSUPPORTED'}},
 {id:'empty',author:{role:'assistant'},recipient:'all',content:{content_type:'text',parts:[' ']}},
 {id:'a',author:{role:'assistant'},recipient:'all',content:{content_type:'text',parts:['Mention [Non-text part omitted] <Cite ref="sourceA"/> <Link url={sourceB.url.uri}>B</Link>']},metadata:{content_references:[
  {type:'webpage',ref_id:'sourceA',url:'https://example.com/a',unrelated:'PRIVATE_METADATA'},
  {type:'grouped_webpages',items:[{ref_id:'sourceB',url:'https://example.com/b'}]},
  {type:'webpage',ref_id:'sourceA',url:'https://example.com/private?token=secret'},
  {type:'webpage',ref_id:'unrelated',url:'https://example.com/unrelated'},
  {type:'webpage',ref_id:'sourceB',url:'javascript:alert(1)'}
 ]}},
 {id:'hidden',author:{role:'assistant'},recipient:'all',channel:'analysis',content:{content_type:'text',parts:['PRIVATE_REASONING']}}
],page_info:{has_next_page:false,has_previous_page:false}};
let calls=0;
globalThis.fetch=async u=>{calls++;const r=new Response(JSON.stringify(u.endsWith('/api/auth/session')?{accessToken:sentinel}:data),{headers:{'content-type':'application/json'}});Object.defineProperty(r,'url',{value:u});return r;};
const r=await collectApiConversation(path);assert(!r.failure);assert.equal(calls,2);assert.deepEqual(r.messages.map(m=>m.id),['u','a']);assert.deepEqual(r.capture_stats,{non_text_parts:1,unsupported_records:1,empty_text_records:1});assert.deepEqual(r.messages[1].sources,[{id:'sourceA',url:'https://example.com/a'},{id:'sourceB',url:'https://example.com/b'}]);assert(!/PRIVATE_|SYNTHETIC_AUTH_ONLY|token=secret|unrelated|javascript:/.test(JSON.stringify(r)));
console.log('PASS: observed capture counts, message-bound reference allowlist, unsafe/unrelated/hidden source exclusion, no added requests');
