// Independent implementation; private web endpoint, not a supported public API.
export async function collectApiConversation(expectedPath) {
  // Serialized into the active tab's isolated world; no external dependencies.
  // Do not read credentials, raw hidden messages or transfer the unfiltered response.
  const fail = code => ({failure:{code,stage:'api'}});
  const origin = 'https://chatgpt.com';
  const startPath = location.pathname;
  const match = /\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(startPath);
  if(location.origin!==origin || startPath!==expectedPath || !match) return fail('API_UNSUPPORTED_PAGE');
  const id=match[1];
  const endpoint=origin+'/backend-api/conversation/'+id;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  const maxBytes=32*1024*1024;
  let stage='request';
  try {
    const response=await fetch(endpoint,{method:'GET',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});
    if(response.status===401||response.status===403||response.status===404) return fail('API_UNAVAILABLE_'+response.status);
    if(response.status===429) return fail('API_RATE_LIMITED');
    if(!response.ok) return fail('API_HTTP_ERROR');
    if(response.redirected||response.url!==endpoint) return fail('API_ORIGIN_MISMATCH');
    if(!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type')||'')) return fail('API_NOT_JSON');
    if(Number(response.headers.get('content-length')||0)>maxBytes||!response.body) return fail('API_RESPONSE_LIMIT');
    stage='decode';
    const reader=response.body.getReader();
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let total=0;const chunks=[];
    try {
      for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){controller.abort();return fail('API_RESPONSE_LIMIT');}chunks.push(decoder.decode(value,{stream:true}));}
      chunks.push(decoder.decode());
    } finally {reader.releaseLock();}
    const data=JSON.parse(chunks.join(''));
    stage='schema';
    const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
    const key=x=>typeof x==='string'&&x.length>0&&x.length<=256;
    if(!obj(data)||!obj(data.mapping)||!key(data.current_node)) return fail('API_SCHEMA_UNSUPPORTED');
    // Both identity fields, if supplied, must agree; absence is not proof of identity.
    if(![data.id,data.conversation_id].some(x=>typeof x==='string'&&x.toLowerCase()===id.toLowerCase())||
      [data.id,data.conversation_id].some(x=>x!=null&&(typeof x!=='string'||x.toLowerCase()!==id.toLowerCase()))) return fail('API_CONVERSATION_MISMATCH');
    if(data.has_more===true||data.is_partial===true||data.next_cursor||data.next_page_token) return fail('API_PARTIAL_RESPONSE');
    const chain=[],seen=new Set();let cursor=data.current_node;
    while(cursor!==null){
      if(!key(cursor)||seen.has(cursor)||!Object.hasOwn(data.mapping,cursor)||chain.length>=100000)return fail('API_INVALID_CHAIN');
      seen.add(cursor);
      const n=data.mapping[cursor];
      if(!obj(n)||!Object.hasOwn(n,'parent')||!Object.hasOwn(n,'message')||(n.id!=null&&n.id!==cursor)) return fail('API_INVALID_CHAIN');
      chain.push({node:n,key:cursor});cursor=n.parent;
    }
    const messages=[];const warnings=new Set();
    const excluded=new Set(['system','developer','tool','function']);
    for(const {node,key:nodeKey} of chain.reverse()){
      const m=node.message;
      if(m===null)continue;
      if(!obj(m)||!obj(m.author))return fail('API_SCHEMA_UNSUPPORTED');
      const role=m.author.role;
      if(excluded.has(role))continue;
      if(role!=='user'&&role!=='assistant')return fail('API_SCHEMA_UNSUPPORTED');
      const meta=m.metadata;
      if(meta!=null&&!obj(meta))return fail('API_SCHEMA_UNSUPPORTED');
      if(meta?.is_visually_hidden_from_conversation||meta?.is_user_system_message||meta?.is_hidden||meta?.is_internal||meta?.is_reasoning)continue;
      if(m.channel!=null&&m.channel!=='final')continue;
      if(m.recipient!=null&&m.recipient!=='all')continue;
      // Require an explicit public recipient on assistant API records.
      if(role==='assistant'&&(m.recipient!=='all'||(m.author.name&&m.author.name!=='assistant'))){warnings.add('Assistant records without public-recipient evidence omitted.');continue;}
      const content=m.content;
      if(!obj(content)||typeof content.content_type!=='string')return fail('API_SCHEMA_UNSUPPORTED');
      if(!['text','multimodal_text'].includes(content.content_type)){warnings.add('Non-text or unsupported content omitted.');continue;}
      if(!Array.isArray(content.parts))return fail('API_SCHEMA_UNSUPPORTED');
      const parts=content.parts.map(part=>{
        if(typeof part==='string')return part;
        warnings.add('Non-text parts omitted; no attachments retrieved.');
        return '[Non-text part omitted]';
      });
      const value=parts.join('\n');
      if(!value.trim())continue;
      messages.push({id:nodeKey,role,markdown:value,text:value,...(typeof m.create_time==='number'&&Number.isFinite(m.create_time)?{created_at:m.create_time}:{})});
    }
    if(!messages.some(m=>m.role==='user')||!messages.some(m=>m.role==='assistant'))return fail('API_VISIBLE_ROLES_MISSING');
    if(location.origin!==origin||location.pathname!==startPath)return fail('API_NAVIGATION_CHANGED');
    warnings.add('Only the returned active parent chain was structurally validated; actual UI coverage, special cards, citations and attachments are not guaranteed.');
    return {schema:'astor.conversation.v1',title:typeof data.title==='string'&&data.title.trim()?data.title:'ChatGPT',url:origin+startPath,exported_at:new Date().toISOString(),source:'same_origin_session_api',completeness:'api_active_chain_validated',warnings:[...warnings],messages};
  } catch(e){
    return fail(controller.signal.aborted?'API_TIMEOUT_OR_LIMIT':stage==='decode'?'API_DECODE_ERROR':stage==='schema'?'API_SCHEMA_UNSUPPORTED':'API_REQUEST_FAILED');
  } finally {clearTimeout(timer);}
}
