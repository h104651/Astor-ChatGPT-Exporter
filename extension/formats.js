// Pure local serialization. Never renders conversation content as HTML.
function supplementText(m){
  const s=m.rendered_supplement;if(!s)return '';
  let result='';
  if(typeof s.text==='string'&&s.text.trim()){
    let n=3;for(const x of s.text.matchAll(/`+/g))n=Math.max(n,x[0].length+1);const fence='`'.repeat(n);
    result+='\n\n[已載入網頁文字補充／可能與正文重複]\n\n'+fence+'text\n'+s.text+'\n'+fence;
  }
  if(Array.isArray(s.links)&&s.links.length){
    result+='\n\n[網頁實際觀察連結／未證實與特定引用對應]\n'+s.links.map(x=>'- '+x.label.replace(/[\r\n]+/g,' ')+' — '+x.url).join('\n');
  }
  return result;
}
export function formatConversation(c, format) {
  if(format==='json')return JSON.stringify(c,null,2)+'\n';
  if(!['md','md-raw','txt'].includes(format))throw Error('Unsupported format');
  const md=format!=='txt', raw=format==='md-raw';
  const header=[(md?'# ':'')+c.title,`Source: ${c.url||'local archive'}`,`Exported: ${c.exported_at}`,`Exported local: ${localExportTime(c.exported_at).iso}`,`Messages: ${c.messages.length}`,`Completeness: ${c.completeness}`, ...(c.quality?['UI parity: '+c.quality.ui_parity,'Quality indicators: '+(c.quality.indicator_counts||'observed only'),'Export variant: '+(raw?'original':'readable'),'User messages: '+c.quality.users,'Assistant messages: '+c.quality.assistants,'Converted messages: '+c.quality.converted_messages,'Original fallback messages: '+c.quality.raw_fallback_messages,'Non-text placeholder mentions: '+c.quality.non_text_placeholders,...(Number.isInteger(c.quality.non_text_parts)?['Non-text parts observed: '+c.quality.non_text_parts,'Unsupported records observed: '+c.quality.unsupported_records,'Empty text records observed: '+c.quality.empty_text_records]:[]),'Resolved references: '+(c.quality.resolved_references||0),'Compacted blank lines: '+(c.quality.compacted_blank_lines||0),'Mounted evidence: '+(c.quality.mounted_evidence_status||'not_available'),'Mounted assistant matches: '+(c.quality.mounted_assistant_matches||0),'Rendered supplements: '+(c.quality.rendered_supplements||0),'Observed link supplements: '+(c.quality.observed_link_supplements||0),'Mounted ambiguous/limited: '+(c.quality.mounted_ambiguous||0)+' / '+(c.quality.mounted_limited||0),'Unresolved references: '+c.quality.unresolved_references,'Unresolved display sections: '+c.quality.unresolved_dynamic,'Media not retrieved: '+c.quality.unresolved_media]:[]),...(c.api?['API mode: '+c.api.mode,'API pages: '+c.api.pages,'API requests: '+c.api.requests,...(Number.isFinite(c.api.received_bytes)?['API received bytes: '+c.api.received_bytes,'API largest accepted page bytes: '+c.api.largest_page_bytes,'API final page turns: '+c.api.page_turns,'API size adjustments: '+c.api.size_adjustments]:[])]:[]),...(Number.isFinite(c.elapsed_ms)?['Capture elapsed (ms): '+c.elapsed_ms]:[]),...c.warnings.map(w=>'Warning: '+w)].join('\n');
  return header+'\n\n'+c.messages.map((m,i)=>`${md?'## ':''}${i+1}. ${m.role==='user'?'User':'ChatGPT'}\n\n${raw?(m.original_markdown??m.markdown??m.text??''):((md?m.markdown:m.text)||m.markdown||'')+supplementText(m)}`).join('\n\n---\n\n')+'\n';
}
// One captured instant for all formats. Local time follows the browser/OS zone;
// the file header keeps UTC and its local offset for unambiguous verification.
function localExportTime(value){
  const d=new Date(value);
  if(typeof value!=='string'||!Number.isFinite(d.getTime()))throw Error('Invalid export timestamp');
  const pad=n=>String(n).padStart(2,'0');
  const date=String(d.getFullYear()).padStart(4,'0')+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const time=[d.getHours(),d.getMinutes(),d.getSeconds()].map(pad);
  const offset=-d.getTimezoneOffset(),absolute=Math.abs(offset);
  const zone=(offset<0?'-':'+')+pad(Math.floor(absolute/60))+':'+pad(absolute%60);
  return {stamp:date+'_'+time.join('-'),iso:date+'T'+time.join(':')+zone};
}
function safeFilenameTitle(title){
  let name=String(title??'').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'_').trim().replace(/[. ]+$/g,'');
  // Bound UTF-16 units without splitting a surrogate pair (e.g. an emoji).
  let result='';for(const ch of name){if(result.length+ch.length>100)break;result+=ch;}
  name=result.replace(/[. ]+$/g,'')||'ChatGPT';
  // Windows also reserves device names followed by a dot and extension.
  if(/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(name))name='_'+name;
  return name;
}
export function filename(c,format){
  if(!['md','md-raw','txt','json','handoff','handoff-jsonl','evidence','evidence-jsonl','continuation','delta'].includes(format))throw Error('Unsupported format');
  return safeFilenameTitle(c.title)+'_'+localExportTime(c.exported_at).stamp+(format==='md-raw'?'-raw.md':format==='handoff'?'-handoff.json':format==='handoff-jsonl'?'-handoff.jsonl':format==='evidence'?'-evidence_index.json':format==='evidence-jsonl'?'-evidence_index.jsonl':format==='continuation'?'-continuation.json':format==='delta'?'-delta.json':'.'+format);
}
// Optional offline import of official ChatGPT conversations.json, never raw credential data.
export function fromArchive(item){
  if(!item||typeof item.mapping!=='object'||!item.mapping||!item.current_node)throw Error('Missing mapping/current_node');
  const path=[],seen=new Set();let id=item.current_node;const warnings=new Set();
  while(id!=null){if(seen.has(id))throw Error('Conversation mapping contains a cycle');seen.add(id);if(!Object.hasOwn(item.mapping,id))throw Error('Conversation mapping is missing a parent');const n=item.mapping[id];if(!n||!Object.hasOwn(n,'parent'))throw Error('Invalid conversation node');path.push(n);id=n.parent;}
  const messages=[];
  for(const n of path.reverse()){const m=n.message;if(!m||!['user','assistant'].includes(m.author?.role)||m.metadata?.is_visually_hidden_from_conversation||m.metadata?.is_user_system_message||m.metadata?.is_hidden||m.metadata?.is_internal||m.metadata?.is_reasoning||m.channel!=null&&m.channel!=='final')continue;if(m.recipient&&m.recipient!=='all')continue;if(m.content?.content_type&&!['text','multimodal_text'].includes(m.content.content_type)){warnings.add('Unsupported content type omitted.');continue;}const parts=m.content?.parts;let content='';if(Array.isArray(parts)){content=parts.map(p=>{if(typeof p==='string')return p;warnings.add('Non-text content omitted.');return '[Non-text content omitted]';}).join('\n');}else if(typeof m.content?.text==='string'&&m.content.content_type==='text')content=m.content.text;else{warnings.add('Unsupported content type omitted.');continue;}messages.push({id:m.id||n.id||null,role:m.author.role,markdown:content,text:content,...(typeof m.create_time==='number'&&Number.isFinite(m.create_time)?{created_at:m.create_time}:{})});}
  warnings.add('Validated active parent chain of the supplied archive only; does not establish that the archive is current or that all UI content is included.');
  return {schema:'astor.conversation.v1',title:String(item.title||'ChatGPT'),url:'',exported_at:new Date().toISOString(),source:'official_archive',completeness:'archive_active_chain_validated',warnings:[...warnings],messages};
}
