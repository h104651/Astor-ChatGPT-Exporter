// User-initiated, same-origin session authorization; undocumented web API.
// Self-contained for isolated-world execution. Never return raw API/session data.
export async function collectApiConversation(expectedPath) {
  const origin='https://chatgpt.com', path=location.pathname;
  let totalBytes=0,requests=0,pages=0,stage='page_validation',pageTurns=100,sizeAdjustments=0,largestPageBytes=0,lastResponseBytes=0;
  const failure=code=>({failure:{code,stage:'api',diagnostics:{phase:stage,pages,requests,page_turns:pageTurns,size_adjustments:sizeAdjustments,received_bytes:totalBytes,last_response_bytes:lastResponseBytes,largest_page_bytes:largestPageBytes}}});
  const match=/\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(path);
  if(location.origin!==origin||path!==expectedPath||!match)return failure('API_UNSUPPORTED_PAGE');
  const id=match[1], controller=new AbortController();
  const MiB=1024*1024, normalPageBudget=32*MiB, largePageBudget=256*MiB;
  let timer=null,token='';stage='session';
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const key=x=>typeof x==='string'&&x.length>0&&x.length<=256;
  const stable=()=>location.origin===origin&&location.pathname===path;
  const stop=code=>{throw {exportCode:code};};
  const warnings=new Set();
  const captureStats={non_text_parts:0,unsupported_records:0,empty_text_records:0};
  // Inventory describes observations, NOT visibility of excluded records.
  // Never read excluded roles' content or export their IDs, fields or payloads.
  const audit={schema:'astor.record-audit.v1',observed_records:0,dispositions:{},unsupported_types:{},omissions:[]};
  let recordLocation={page_from_latest:0,record_in_page:0};
  const bump=(obj,k)=>obj[k]=(Object.hasOwn(obj,k)?obj[k]:0)+1;
  const outcome=k=>bump(audit.dispositions,k);
  const knownTypes={
    text:'text',multimodal_text:'text',code:'code_candidate',execution_output:'execution_result_candidate',
    tool_call:'tool_call_candidate',tool_result:'tool_result_candidate',function_call:'tool_call_candidate',
    function_result:'tool_result_candidate',computer_output:'execution_result_candidate',
    tether_browsing_display:'search_or_display_candidate',tether_quote:'reference_candidate',
    browsing_result:'search_candidate',search_result:'search_candidate',webpage:'reference_candidate',
    file:'attachment_candidate',file_reference:'attachment_candidate',image:'attachment_candidate',
    image_asset_pointer:'attachment_candidate',audio_asset_pointer:'attachment_candidate',
    video_asset_pointer:'attachment_candidate',asset_pointer:'attachment_candidate',
    display:'ui_candidate',ui:'ui_candidate',chart:'ui_candidate',widget:'ui_candidate',
    system_error:'transport_candidate',status:'transport_candidate',
    thoughts:'internal_candidate',reasoning:'internal_candidate',reasoning_recap:'internal_candidate',analysis:'internal_candidate'
  };
  // Unknown identifier-shaped content type labels may be counted, never their
  // values. Unrecognized shapes are grouped; no arbitrary metadata traversal.
  const typeLabel=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,47}$/.test(x)&&!/(?:token|secret|password|credential|authorization)/i.test(x)?x:'unknown_type';
  const classify=x=>Object.hasOwn(knownTypes,x)?knownTypes[x]:'unknown';
  function noteUnsupported(role,type){
    const label=typeLabel(type),category=classify(label);
    bump(audit.unsupported_types,label);
    audit.omissions.push({...recordLocation,role,content_type:label,category,reason:'unsupported_public_candidate_visibility_unverified',payload:'not_exported'});
  }
  function describeParts(parts){
    return parts.map((p,index)=>typeof p==='string'?{index,kind:'text',utf16_length:p.length}:{index,kind:'non_text',content_type:typeLabel(obj(p)?p.content_type:undefined),status:'not_retrieved'});
  }
  function attachmentDescriptors(meta){
    if(!Array.isArray(meta?.attachments))return [];
    return meta.attachments.filter(obj).map(x=>({
      ...(typeof x.name==='string'?{name:x.name}:{}),
      ...(typeof x.mime_type==='string'&&/^[\w.+-]+\/[\w.+-]+$/.test(x.mime_type)?{mime_type:x.mime_type}:{}),
      ...(Number.isSafeInteger(x.size)&&x.size>=0?{size_bytes:x.size}:{}),
      status:'metadata_only_not_retrieved'
    }));
  }
  try {
    async function read(route,authenticated,maxBytes){
      if(!stable())stop('API_NAVIGATION_CHANGED');
      const target=new URL(route,origin);
      if(target.origin!==origin||target.username||target.password||target.hash||
         !(target.pathname==='/api/auth/session'&&!authenticated||
           authenticated&&(target.pathname==='/backend-api/conversations/'+id||target.pathname==='/backend-api/conversation/'+id)))stop('API_ORIGIN_MISMATCH');
      const headers={Accept:'application/json'};
      if(authenticated)headers.Authorization='Bearer '+token;
      requests++;lastResponseBytes=0;
      timer=setTimeout(()=>controller.abort(),120000);
      try {
      const response=await fetch(target.href,{method:'GET',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers,signal:controller.signal});
      if(response.redirected||response.url!==target.href)stop('API_ORIGIN_MISMATCH');
      if(!response.ok){
        if(response.body)await response.body.cancel().catch(()=>{});
        return {status:response.status};
      }
      if(!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type')||''))stop('API_NOT_JSON');
      if(!response.body)stop('API_RESPONSE_BODY_MISSING');
      const declared=Number(response.headers.get('content-length')||0);
      if(declared>maxBytes){lastResponseBytes=declared;void response.body.cancel().catch(()=>{});stop('API_PAGE_BYTES_LIMIT');}
      const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
      const chunks=[];let bytes=0;
      try {
        for(;;){
          const {done,value}=await reader.read();if(done)break;
          bytes+=value.byteLength;totalBytes+=value.byteLength;lastResponseBytes=bytes;
          if(bytes>maxBytes){void reader.cancel().catch(()=>{});stop('API_PAGE_BYTES_LIMIT');}
          chunks.push(decoder.decode(value,{stream:true}));
        }
        chunks.push(decoder.decode());
        const data=JSON.parse(chunks.join(''));return {status:response.status,data,bytes};
      } catch(e){if(e?.exportCode)throw e;stop(controller.signal.aborted?'API_TIMEOUT':'API_DECODE_ERROR');}
      finally{reader.releaseLock();}
      }finally{clearTimeout(timer);timer=null;}
    }
    function http(status){
      if(status===401||status===403)stop('API_AUTH_REFUSED_'+status);
      if(status===429)stop('API_RATE_LIMITED');
      stop('API_HTTP_'+status);
    }
    function identity(data){
      if(!obj(data))stop('API_SCHEMA_UNSUPPORTED');
      const ids=[data.id,data.conversation_id].filter(x=>x!=null);
      if(!ids.length||ids.some(x=>typeof x!=='string'||x.toLowerCase()!==id.toLowerCase()))stop('API_CONVERSATION_MISMATCH');
    }
    function visible(m,messageId){
      audit.observed_records++;
      if(!obj(m)||!obj(m.author))stop('API_SCHEMA_UNSUPPORTED');
      const role=m.author.role;
      if(['system','developer'].includes(role)){outcome('excluded_system_or_developer');return null;}
      if(['tool','function'].includes(role)){outcome('excluded_tool_or_function_role');return null;}
      if(!['user','assistant'].includes(role))stop('API_SCHEMA_UNSUPPORTED');
      const meta=m.metadata;
      if(meta!=null&&!obj(meta))stop('API_SCHEMA_UNSUPPORTED');
      if(meta?.is_visually_hidden_from_conversation||meta?.is_user_system_message||meta?.is_hidden||meta?.is_internal||meta?.is_reasoning){outcome('excluded_hidden');return null;}
      if(m.channel!=null&&m.channel!=='final'){outcome('excluded_nonfinal_channel');return null;}
      if(m.recipient!=null&&m.recipient!=='all'){outcome('excluded_nonpublic_recipient');return null;}
      if(role==='assistant'&&(m.recipient!=='all'||(m.author.name&&m.author.name!=='assistant'))){outcome('excluded_unverified_assistant');warnings.add('Assistant records without public recipient omitted.');return null;}
      const content=m.content;
      if(!obj(content)||typeof content.content_type!=='string')stop('API_SCHEMA_UNSUPPORTED');
      if(!['text','multimodal_text'].includes(content.content_type)){captureStats.unsupported_records++;outcome('unsupported_candidate');noteUnsupported(role,content.content_type);warnings.add('Unsupported non-text content omitted.');return null;}
      if(!Array.isArray(content.parts))stop('API_SCHEMA_UNSUPPORTED');
      const value=content.parts.map(p=>{
        if(typeof p==='string')return p;
        captureStats.non_text_parts++;warnings.add('Non-text parts omitted; attachments not retrieved.');return '[Non-text part omitted]';
      }).join('\n');
      if(!value.trim()){captureStats.empty_text_records++;outcome('empty_text');return null;}
      outcome('exported_text');
      // Only substitute citation markers, never arbitrary text or raw metadata.
      let markdown=value;
      // Only public webpage references attached to this visible assistant text.
      // No generic metadata traversal, no URL fetching and no guessed mapping.
      const sources=[],sourceKeys=new Set();
      const addSource=(candidate,matched)=>{
        if(!obj(candidate)||sources.length>=256)return;
        const refId=typeof candidate.ref_id==='string'?candidate.ref_id:typeof candidate.ref==='string'?candidate.ref:'';
        if(!/^[A-Za-z0-9_-]{1,128}$/.test(refId)||(!matched&&!value.includes(refId)))return;
        const url=candidate.url;
        if(typeof url!=='string'||url.length>4096||!/^https?:\/\/[^\s<>"'()\\]+$/i.test(url))return;
        try{const u=new URL(url);if(u.username||u.password||[...u.searchParams.keys()].some(k=>/^(?:access[_-]?token|auth|authorization|token|signature|sig|api[_-]?key|x-amz-.+)$/i.test(k)))return;}catch{return;}
        const pair=JSON.stringify([refId,url]);if(sourceKeys.has(pair))return;
        sourceKeys.add(pair);sources.push({id:refId,url});
      };
      if(role==='assistant'&&Array.isArray(meta?.content_references)){
        for(const ref of meta.content_references){
          if(obj(ref)&&['grouped_webpages','webpage'].includes(ref.type)){
            const matched=typeof ref.matched_text==='string'&&ref.matched_text.length>0&&value.includes(ref.matched_text);
            addSource(ref,matched);
            if(Array.isArray(ref.items))for(const item of ref.items.slice(0,256))addSource(item,matched);
          }
          if(!obj(ref)||typeof ref.matched_text!=='string'||!ref.matched_text||
             !/[\uE000-\uF8FF]/.test(ref.matched_text)||typeof ref.alt!=='string'||ref.alt.length>4096)continue;
          if(!markdown.includes(ref.matched_text))continue;
          if(!['grouped_webpages','webpage'].includes(ref.type))continue;
          markdown=markdown.split(ref.matched_text).join(ref.alt);
        }
      }
      if(/[\uE000-\uF8FF]/.test(markdown))warnings.add('Some rich rendering markers are unresolved.');
      return {id:messageId,role,markdown,text:value,parts_layout:describeParts(content.parts),attachment_descriptors:attachmentDescriptors(meta),record_location:{...recordLocation},...(sources.length?{sources}:{}),...(typeof m.create_time==='number'&&Number.isFinite(m.create_time)?{created_at:m.create_time}:{})};
    }
    let session;
    try{session=await read('/api/auth/session',false,MiB);}catch(e){if(e?.exportCode==='API_PAGE_BYTES_LIMIT')stop('API_SESSION_BYTES_LIMIT');throw e;}
    if(session.status!==200)http(session.status);
    if(!obj(session.data)||typeof session.data.accessToken!=='string'||!/^[\x21-\x7e]{1,16384}$/.test(session.data.accessToken))stop('API_SESSION_UNAVAILABLE');
    token=session.data.accessToken;session=null;
    stage='conversation';
    const plural='/backend-api/conversations/'+id;
    const route=before=>plural+'?num_turns='+pageTurns+(before?'&before='+encodeURIComponent(before):'');
    // The page budget bounds peak parsing cost, not total conversation length.
    // Retry only our own local size refusal, at the same cursor with fewer turns.
    // No retry for auth, rate limit, transport, schema or server HTTP errors.
    async function readPage(before){
      for(;;){
        try{
          const result=await read(route(before),true,pageTurns===1?largePageBudget:normalPageBudget);
          if(result.status===200)largestPageBytes=Math.max(largestPageBytes,result.bytes||0);
          return result;
        }catch(e){
          if(e?.exportCode!=='API_PAGE_BYTES_LIMIT')throw e;
          if(pageTurns===1)stop('API_SINGLE_TURN_BYTES_LIMIT');
          pageTurns=Math.max(1,Math.floor(pageTurns/2));sizeAdjustments++;
        }
      }
    }
    let result=await readPage('');
    let title='',messages=[],mode='',branchAnchor=null,anchorPages=0;
    if(result.status===404||result.status===405){
      // Only route-not-found on the first plural request permits legacy fallback.
      try{result=await read('/backend-api/conversation/'+id,true,largePageBudget);}catch(e){if(e?.exportCode==='API_PAGE_BYTES_LIMIT')stop('API_LEGACY_BYTES_LIMIT');throw e;}
      if(result.status===200)largestPageBytes=Math.max(largestPageBytes,result.bytes||0);
      if(result.status!==200)http(result.status);
      const d=result.data;identity(d);
      if(!obj(d.mapping)||!key(d.current_node))stop('API_SCHEMA_UNSUPPORTED');
      if(d.has_more===true||d.is_partial===true||d.next_cursor||d.next_page_token||d.page_info?.has_previous_page||d.page_info?.has_next_page)stop('API_PARTIAL_RESPONSE');
      branchAnchor=d.current_node;anchorPages=1;
      const seen=new Set(),chain=[];let cursor=d.current_node;
      while(cursor!==null){
        if(!key(cursor)||seen.has(cursor)||!Object.hasOwn(d.mapping,cursor))stop('API_INVALID_CHAIN');
        seen.add(cursor);const n=d.mapping[cursor];
        if(!obj(n)||!Object.hasOwn(n,'parent')||!Object.hasOwn(n,'message')||(n.id!=null&&n.id!==cursor))stop('API_INVALID_CHAIN');
        if(n.message!==null)chain.push([n.message,cursor]);
        cursor=n.parent;
      }
      messages=chain.reverse().map(([m,k],i)=>{recordLocation={page_from_latest:1,record_in_page:i+1};return visible(m,k);}).filter(Boolean);
      title=d.title;pages=1;mode='legacy_mapping';
    }else{
      const seenIds=new Set(),seenCursors=new Set(),batches=[];
      let first=true;
      for(;;){
        if(result.status!==200)http(result.status);
        const d=result.data;identity(d);pages++;
        if(!Array.isArray(d.messages)||!obj(d.page_info)||typeof d.page_info.has_previous_page!=='boolean'||typeof d.page_info.has_next_page!=='boolean')stop('API_SCHEMA_UNSUPPORTED');
        if(d.is_partial===true||d.has_more===true)stop('API_PARTIAL_RESPONSE');
        if(first){
          if(d.page_info.has_next_page)stop('API_PARTIAL_RESPONSE');
          title=d.title;
        }
        if(d.current_node!=null){
          if(!key(d.current_node))stop('API_SCHEMA_UNSUPPORTED');
          if(branchAnchor!==null&&d.current_node!==branchAnchor)stop('API_CONVERSATION_CHANGED');
          branchAnchor=d.current_node;anchorPages++;
        }
        if(!d.messages.length)stop('API_EMPTY_PAGE');
        const batch=[];
        for(let recordIndex=0;recordIndex<d.messages.length;recordIndex++){
          const m=d.messages[recordIndex];recordLocation={page_from_latest:pages,record_in_page:recordIndex+1};
          if(!obj(m)||!key(m.id)||seenIds.has(m.id))stop('API_DUPLICATE_OR_INVALID_MESSAGE');
          seenIds.add(m.id);
          const v=visible(m,m.id);if(v)batch.push(v);
        }
        batches.push(batch);
        if(!d.page_info.has_previous_page)break;
        const cursor=d.page_info.start_cursor;
        if(!key(cursor)||seenCursors.has(cursor))stop('API_PAGINATION_LIMIT_OR_LOOP');
        seenCursors.add(cursor);
        first=false;result=null;result=await readPage(cursor);
      }
      messages=batches.reverse().flat();mode='paginated_messages';
    }
    if(!messages.some(m=>m.role==='user')||!messages.some(m=>m.role==='assistant'))stop('API_VISIBLE_ROLES_MISSING');
    if(!stable())stop('API_NAVIGATION_CHANGED');
    // Fail closed if a server record echoes the credential into exportable fields.
    const safeTitle=typeof title==='string'&&title.trim()?title:'ChatGPT';
    if(safeTitle.includes(token)||JSON.stringify(audit).includes(token)||messages.some(m=>m.id.includes(token)||m.markdown.includes(token)||m.text.includes(token)||JSON.stringify([m.sources||[],m.parts_layout,m.attachment_descriptors]).includes(token)))stop('API_SENSITIVE_OUTPUT');
    warnings.add('Active branch only; structured response validated, actual UI parity and special content not guaranteed.');
    return {schema:'astor.conversation.v1',title:safeTitle,url:origin+path,exported_at:new Date().toISOString(),source:'same_origin_session_api',completeness:'api_active_chain_validated',api:{mode,pages,requests,received_bytes:totalBytes,largest_page_bytes:largestPageBytes,page_turns:pageTurns,size_adjustments:sizeAdjustments},capture_stats:captureStats,record_audit:audit,branch_evidence:{scope:'active_branch_only',method:mode,terminal_boundary_observed:true,ui_parity:'unverified',anchor_status:anchorPages===0?'not_supplied':anchorPages===pages?'consistent_on_all_pages':'partially_supplied',anchor_pages_observed:anchorPages,visible_anchor_id:messages.some(m=>m.id===branchAnchor)?branchAnchor:null},warnings:[...warnings],messages};
  }catch(e){return failure(e?.exportCode||(controller.signal.aborted?'API_TIMEOUT':stage==='session'?'API_SESSION_FAILED':'API_REQUEST_FAILED'));}
  finally{token='';controller.abort();clearTimeout(timer);}
}
