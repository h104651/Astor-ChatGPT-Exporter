// Original implementation. This function is serialized by scripting.executeScript.
// It uses only the rendered DOM in the isolated world; it never requests a URL.
export async function collectConversation() {
  let stage = 'page_validation';
  const diagnostics = { main_present: false, role_nodes: 0, main_role_nodes: 0, visible_role_nodes: 0, turn_nodes: 0, shell_assistants: 0, shell_users: 0, shell_turns: 0, observed_users: 0, observed_assistants: 0 };
  const fail = code => ({ failure: { code, stage, diagnostics } });
  try {
  const startUrl = location.href;
  if (location.origin !== 'https://chatgpt.com' && location.origin !== 'https://chat.openai.com') throw Error('Not a ChatGPT page');
  const url = new URL(startUrl);
  if (!/\/c\/[^/]+/.test(url.pathname) && !/^\/share\/[^/]+/.test(url.pathname)) throw Error('Open a saved conversation first');
  const start = Date.now(), limit = 100000, warnings = new Set();
  const rows = new Map();
  const delay = ms => new Promise(r => setTimeout(r, ms));
  const safeLink = raw => {
    try { const u = new URL(raw, startUrl); return ['https:', 'http:'].includes(u.protocol) ? u.href.replace(/[()<>\s]/g, c => encodeURIComponent(c)) : ''; } catch { return ''; }
  };
  const fence = (s, lang='') => { const n = Math.max(3, ...Array.from(s.matchAll(/`+/g), m => m[0].length+1)); const f = '`'.repeat(n); return `\n\n${f}${lang}\n${s}\n${f}\n\n`; };
  const md = node => {
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (['button','script','style','svg','input','textarea','select','noscript'].includes(tag) || node.hidden || node.getAttribute('aria-hidden') === 'true' || node.classList.contains('sr-only')) return '';
    if (tag === 'pre') { const code = node.querySelector('code') || node; const lang = [...code.classList].find(x => /^language-[\w+-]+$/.test(x))?.slice(9) || ''; return fence(code.textContent || '',lang); }
    if (tag === 'math') { const tex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent; return tex ? `$${tex}$` : node.textContent || ''; }
    if (node.classList.contains('katex')) { const tex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent; if(tex) return `$${tex}$`; }
    if (tag === 'img') { warnings.add('Images are represented by alt text only; no attachments or image bytes exported.'); return `[Image: ${node.getAttribute('alt') || 'image'}]`; }
    if (tag === 'table') { const data = [...node.querySelectorAll('tr')].map(tr => [...tr.cells].map(td => [...td.childNodes].map(md).join('').trim().replace(/\|/g,'\\|').replace(/\s*\n\s*/g,' '))); if (!data.length) return ''; const n=Math.max(...data.map(r=>r.length)); const line=r=>'| '+Array.from({length:n},(_,i)=>r[i]||'').join(' | ')+' |'; return '\n\n'+[line(data[0]),line(Array(n).fill('---')),...data.slice(1).map(line)].join('\n')+'\n\n'; }
    const body = [...node.childNodes].map(md).join('');
    if (tag==='a') {const href=safeLink(node.getAttribute('href')||''); return href ? `[${body || href}](${href})` : body;}
    if (tag==='code') {const n=Math.max(1,...Array.from(body.matchAll(/`+/g),m=>m[0].length+1)); const f='`'.repeat(n);return f+(body.includes('`')?' '+body+' ':body)+f;}
    if (tag==='strong'||tag==='b') return `**${body}**`;
    if (tag==='em'||tag==='i') return `*${body}*`;
    if (tag==='del'||tag==='s') return `~~${body}~~`;
    if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(+tag[1])} ${body.trim()}\n\n`;
    if (tag==='br') return '\n';
    if (tag==='hr') return '\n\n---\n\n';
    if (tag==='blockquote') return '\n\n'+body.trim().split('\n').map(x=>'> '+x).join('\n')+'\n\n';
    if (tag==='ul'||tag==='ol') { let n=Number(node.getAttribute('start')||1); return '\n'+[...node.children].filter(c=>c.tagName==='LI').map(c=>{const s=[...c.childNodes].map(md).join('').trim();return (tag==='ol'?`${n++}. `:'- ')+s.replace(/\n/g,'\n  ');}).join('\n')+'\n'; }
    if (['p','div','section','article','li'].includes(tag)) return body ? '\n'+body+'\n' : '';
    return body;
  };
  // Evidence from the live assistant selection path: response body, assistant wrapper,
  // and opaque turn key are ordinary DOM nodes outside the legacy main region.
  const assistantSelector = '[data-chatgpt-assistant-response]';
  const userSelector = '[data-user-message-bubble]';
  const transcriptSelector = '[data-rail-chat-transcript][data-chatgpt-conversation-selection-target]';
  const messageSelector = '[data-message-author-role], [data-chatgpt-assistant-response], [data-user-message-bubble]';
  const roleOf = n => n.matches(assistantSelector) ? 'assistant' : n.matches(userSelector) ? 'user' : n.getAttribute('data-message-author-role');
  const messages = () => [...document.querySelectorAll(messageSelector)].filter(n =>
    ['user','assistant'].includes(roleOf(n)) &&
    !n.parentElement?.closest(messageSelector) &&
    !n.closest('[hidden], [aria-hidden="true"]') &&
    n.getClientRects().length > 0 &&
    (n.matches(assistantSelector)
      ? !!(n.closest('[data-turn-key]') && n.querySelector('[data-response-body]'))
      : n.matches(userSelector)
        ? !!n.closest('[data-turn-key]')
        : !!n.closest('main, [data-turn-key], [data-testid^="conversation-turn-"]')) &&
    (!n.matches(assistantSelector + ', ' + userSelector) || !!n.closest(transcriptSelector))
  );
  stage = 'message_discovery';
  diagnostics.main_present = !!document.querySelector('main');
  diagnostics.role_nodes = document.querySelectorAll('[data-message-author-role]').length;
  diagnostics.main_role_nodes = document.querySelector('main')?.querySelectorAll('[data-message-author-role]').length || 0;
  diagnostics.turn_nodes = document.querySelectorAll('[data-testid^="conversation-turn-"]').length;
  diagnostics.shell_assistants = document.querySelectorAll(assistantSelector).length;
  diagnostics.shell_users = document.querySelectorAll(userSelector).length;
  diagnostics.shell_turns = document.querySelectorAll('[data-turn-key]').length;
  const initial = messages();
  diagnostics.visible_role_nodes = initial.length;
  if (!initial.length) return fail('NO_VISIBLE_MESSAGES');
  stage = 'scroll_container';
  let scroller = initial[0].closest('[data-app-action-timeline-scroll]') || initial[0].parentElement;
  while(scroller && !(scroller.scrollHeight > scroller.clientHeight+10 && /(auto|scroll|overlay)/.test(getComputedStyle(scroller).overflowY))) scroller=scroller.parentElement;
  scroller ||= document.scrollingElement;
  if (!scroller) throw Error('Cannot locate conversation scroll container');
  const original = scroller.scrollTop;
  const snapshot = () => {
    if (location.href !== startUrl) throw Error('Conversation changed during export');
    if (Date.now()-start>limit) throw Error('Scan reached time limit');
    for (const n of messages()) {
      const role = roleOf(n);
      const shell = n.matches(assistantSelector);
      const shellUser = n.matches(userSelector);
      const turn=n.closest('[data-turn-key], [data-testid^="conversation-turn-"]');
      const turnLabel=turn?.getAttribute('data-testid')||'';
      const turnIndex=/^conversation-turn-(\d+)$/.exec(turnLabel)?.[1];
      const body=shell ? n.querySelector('[data-response-body]') : (n.querySelector('.markdown, [data-message-content]')||n);
      if (!body) continue;
      // Keep whitespace inside code blocks: never globally trim or collapse interior lines.
      // User bubble may put visually rendered text inside aria-hidden spans; use
      // visible innerText for prompts rather than dropping them in the rich serializer.
      const rendered = body.innerText?.trim() || '';
      const markdown = shellUser ? (rendered || md(body).trim()) : md(body).trim();
      const text=rendered||markdown;
      const nativeId=n.getAttribute('data-message-id');
      const ordinal=turn ? [...turn.querySelectorAll(messageSelector)].filter(x=>roleOf(x)===role&&!x.parentElement?.closest(messageSelector)).indexOf(n) : -1;
      const turnKey=turn?.getAttribute('data-turn-key');
      const id=nativeId || (turnKey && ordinal>=0 ? JSON.stringify(['shell-turn',turnKey,role,ordinal]) : (turnIndex!==undefined ? `turn:${turnIndex}:${role}:${ordinal}` : null));
      if (!id) {warnings.add('Some messages lack stable IDs; identical content may be merged.');}
      const key=id||`${role}:${markdown}`;
      const prev=rows.get(key);
      if(prev && prev.markdown!==markdown && markdown && prev.markdown) warnings.add('A message changed during scanning; latest observed text retained.');
      if(markdown || text || !prev) rows.set(key,{id:id||null,role,turn_index:turnIndex===undefined?null:Number(turnIndex),ordinal,markdown,text});
    }
  };
  stage = 'scan';
  let reachedTop=false,reachedBottom=false,steps=0;
  try {
    // Reach top first; repeated settling catches some lazy prepend behavior.
    let stable=0,last=-1;
    for(let i=0;i<24;i++) {scroller.scrollTop=0;await delay(180);const h=scroller.scrollHeight;stable=(scroller.scrollTop<=2&&h===last)?stable+1:0;last=h;if(stable>=3){reachedTop=true;break;}}
    if(!reachedTop) warnings.add('Top boundary did not stabilize.');
    snapshot();
    let bottomStable=0,oldHeight=-1;
    while(steps++<1200) {
      const max=Math.max(0,scroller.scrollHeight-scroller.clientHeight);
      if(scroller.scrollTop>=max-3){bottomStable=scroller.scrollHeight===oldHeight?bottomStable+1:0;oldHeight=scroller.scrollHeight;if(bottomStable>=4){reachedBottom=true;break;}}
      else {bottomStable=0;scroller.scrollTop=Math.min(max,scroller.scrollTop+Math.max(100,Math.floor(scroller.clientHeight*.55)));}
      await delay(120);snapshot();
    }
  } catch(e) { if(location.href!==startUrl) throw e; warnings.add(String(e.message||e)); }
  finally {if(location.href===startUrl) scroller.scrollTop=original;}
  if(!reachedBottom) warnings.add('Bottom boundary not confirmed.');
  stage = 'finalize';
  let result=[...rows.values()];
  if (!result.length || !result.some(r=>r.markdown||r.text)) return fail('NO_MESSAGE_TEXT');
  diagnostics.observed_users = result.filter(r=>r.role==='user'&&(r.markdown||r.text)).length;
  diagnostics.observed_assistants = result.filter(r=>r.role==='assistant'&&(r.markdown||r.text)).length;
  if ((diagnostics.shell_assistants || diagnostics.shell_users) && (!diagnostics.observed_users || !diagnostics.observed_assistants)) return fail('SHELL_ROLE_MISSING');
  if(result.every(r=>r.turn_index!==null)) {result.sort((a,b)=>a.turn_index-b.turn_index||a.ordinal-b.ordinal);const indices=[...new Set(result.map(r=>r.turn_index))];if(indices.some((n,i)=>i>0&&n!==indices[i-1]+1))warnings.add('Turn index gaps observed (may indicate hidden or missing turns).');if(indices.length&&indices[0]>2)warnings.add('First observed turn index is unexpectedly high.');}
  else warnings.add('Not all turn indices are available; order uses first observation.');
  if(result.some(r=>!r.markdown&&!r.text))warnings.add('One or more messages have no detected text.');
  if(document.querySelector('[data-testid="stop-button"], button[aria-label="Stop generating"]'))warnings.add('A response may still be streaming.');
  warnings.add('DOM cannot prove complete server-side history; only observed active-branch text is included.');
  return {schema:'astor.conversation.v1',title:document.title.replace(/\s*[-|]\s*ChatGPT\s*$/i,'').trim()||'ChatGPT',url:url.origin+url.pathname,exported_at:new Date().toISOString(),source:'dom',completeness:'unverified',scan:{reached_top:reachedTop,reached_bottom:reachedBottom,steps,observed_users:diagnostics.observed_users,observed_assistants:diagnostics.observed_assistants},warnings:[...warnings],messages:result};
  } catch (e) {
    // Return a serializable, content-free diagnostic rather than losing a rejected promise in Chromium.
    const kind = e instanceof TypeError ? 'TYPE_ERROR' : e instanceof RangeError ? 'RANGE_ERROR' : 'COLLECTOR_ERROR';
    return fail(kind);
  }
}
