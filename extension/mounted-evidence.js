// Manual export only: a bounded, read-only snapshot of already mounted public
// assistant response content. No scrolling, clicks, requests or inferred IDs.
export function collectMountedEvidence(expectedPath,expectedIds){
  const unavailable=()=>({status:'unavailable',messages:[],ambiguous:0,limited:0});
  try{
    const path=location.pathname;
    const match=/\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(path);
    if(location.origin!=='https://chatgpt.com'||path!==expectedPath||!match||!Array.isArray(expectedIds)||expectedIds.length>100000)return unavailable();
    const id=match[1],ids=new Set(expectedIds.filter(x=>typeof x==='string'&&x.length>0&&x.length<=256));
    const transcripts=[...document.querySelectorAll('[data-rail-chat-transcript][data-chatgpt-conversation-selection-target]')];
    const visible=n=>n.getClientRects().length>0&&!n.closest('[hidden], [aria-hidden="true"], [inert]')&&getComputedStyle(n).visibility==='visible';
    const active=transcripts.filter(visible);if(active.length!==1)return unavailable();
    const transcript=active[0],rows=new Map(),conflicts=new Set();let limited=0,total=0;
    const safeUrl=raw=>{
      try{
        const u=new URL(raw,location.origin);
        if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.href.length>4096||u.href.includes('|'))return '';
        if([...u.searchParams.keys()].some(k=>/^(?:access[_-]?token|auth|authorization|token|signature|sig|api[_-]?key|x-amz-.+)$/i.test(k)))return '';
        return u.href.replace(/[()<>\s]/g,c=>encodeURIComponent(c));
      }catch{return '';}
    };
    const nodes=transcript.querySelectorAll('[data-chatgpt-selection-conversation-id][data-chatgpt-selection-message-id]');
    for(const n of nodes){
      if(n.getAttribute('data-chatgpt-selection-conversation-id')!==id||!visible(n))continue;
      const messageId=n.getAttribute('data-chatgpt-selection-message-id');
      if(!ids.has(messageId)||!n.closest('[data-chatgpt-assistant-response]')||!n.closest('[data-response-body]'))continue;
      if(conflicts.has(messageId))continue;
      const text=n.innerText||'';
      if(!text.trim())continue;
      // Oversize evidence is omitted, not silently truncated or substituted.
      if(text.length>100000||total+text.length>2000000){limited++;continue;}
      const links=[],seen=new Set();
      for(const a of n.querySelectorAll('a[href]')){
        if(!visible(a))continue;
        const url=safeUrl(a.getAttribute('href')||'');
        const label=(a.innerText||'').trim();
        if(!url||!label||label.length>1000||seen.has(url))continue;
        if(links.length>=100||total+url.length+label.length>2000000){limited++;break;}
        seen.add(url);links.push({label,url});total+=url.length+label.length;
      }
      const entry={id:messageId,text,links};
      if(rows.has(messageId)){
        if(JSON.stringify(rows.get(messageId))!==JSON.stringify(entry)){rows.delete(messageId);conflicts.add(messageId);}
        continue;
      }
      rows.set(messageId,entry);total+=text.length;
    }
    if(location.origin!=='https://chatgpt.com'||location.pathname!==expectedPath)return unavailable();
    return {status:'observed',messages:[...rows.values()],ambiguous:conflicts.size,limited};
  }catch{return unavailable();}
}
