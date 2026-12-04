import assert from 'node:assert/strict';
import {collectApiConversation} from '../extension/session-api.js';
const id='12345678-1234-1234-1234-123456789abc',path='/c/'+id,origin='https://chatgpt.com';
globalThis.location={origin,pathname:path};
const m=(id,role,type,extra={})=>({id,author:{role},recipient:'all',content:{content_type:type,parts:['PRIVATE_PAYLOAD']},...extra});
const rows=[
 m('privateSystem','system','text'),m('privateTool','tool','execution_output'),m('privateCall','assistant','code',{recipient:'tool'}),m('privateReasoning','assistant','thoughts',{channel:'analysis'}),m('privateHidden','assistant','text',{metadata:{is_internal:true}}),
 m('u','user','multimodal_text',{content:{content_type:'multimodal_text',parts:['question',{content_type:'image_asset_pointer',raw:'PRIVATE_ASSET'}]},metadata:{attachments:[{name:'sample.csv',size:12,mime_type:'text/csv',secret:'PRIVATE_METADATA'}]}}),
 m('unsupported1','assistant','execution_output'),m('unsupported2','assistant','novel_ui_type'),m('a','assistant','text',{content:{content_type:'text',parts:['answer']},create_time:123})
];
globalThis.fetch=async u=>{const r=new Response(JSON.stringify(u.endsWith('/api/auth/session')?{accessToken:'SYNTHETIC_TOKEN_ONLY'}:{conversation_id:id,messages:rows,page_info:{has_next_page:false,has_previous_page:false}}),{headers:{'content-type':'application/json'}});Object.defineProperty(r,'url',{value:u});return r;};
const r=await collectApiConversation(path);assert(!r.failure,JSON.stringify(r.failure));assert.equal(r.messages.length,2);assert.equal(r.record_audit.observed_records,9);assert.equal(Object.values(r.record_audit.dispositions).reduce((a,b)=>a+b,0),9);assert.equal(r.record_audit.dispositions.excluded_tool_or_function_role,1);assert.deepEqual(r.record_audit.unsupported_types,{execution_output:1,novel_ui_type:1});assert.equal(r.record_audit.omissions[0].category,'execution_result_candidate');assert.equal(r.record_audit.omissions[1].category,'unknown');assert.equal(r.record_audit.omissions[0].record_in_page,7);assert.equal(r.messages[0].parts_layout[0].utf16_length,8);assert.equal(r.messages[0].attachment_descriptors[0].name,'sample.csv');assert.equal(r.messages[1].created_at,123);assert(!/PRIVATE_|privateSystem|privateTool|privateCall|privateReasoning|privateHidden|unsupported1|unsupported2|SYNTHETIC_TOKEN_ONLY/.test(JSON.stringify(r)));
console.log('PASS: all record dispositions counted, actual candidate types and positions, excluded payloads/IDs absent, visible part layout and attachment metadata');
