// Pure local serialization. Never renders conversation content as HTML.
export function formatConversation(c, format) {
  if(format==='json')return JSON.stringify(c,null,2)+'\n';
  if(!['md','md-raw','txt'].includes(format))throw Error('Unsupported format');
  const md=format!=='txt', raw=format==='md-raw';
  const header=[(md?'# ':'')+c.title,`Source: ${c.url||'local archive'}`,`Exported: ${c.exported_at}`,`Messages: ${c.messages.length}`,`Completeness: ${c.completeness}`, ...(c.quality?['UI parity: '+c.quality.ui_parity,'Quality indicators: '+(c.quality.indicator_counts||'observed only'),'Export variant: '+(raw?'original':'readable'),'User messages: '+c.quality.users,'Assistant messages: '+c.quality.assistants,'Converted messages: '+c.quality.converted_messages,'Original fallback messages: '+c.quality.raw_fallback_messages,'Non-text placeholders: '+c.quality.non_text_placeholders,'Unresolved references: '+c.quality.unresolved_references,'Unresolved display sections: '+c.quality.unresolved_dynamic,'Media not retrieved: '+c.quality.unresolved_media]:[]),...(c.api?['API mode: '+c.api.mode,'API pages: '+c.api.pages,'API requests: '+c.api.requests]:[]),...(Number.isFinite(c.elapsed_ms)?['Capture elapsed (ms): '+c.elapsed_ms]:[]),...c.warnings.map(w=>'Warning: '+w)].join('\n');
  return header+'\n\n'+c.messages.map((m,i)=>`${md?'## ':''}${i+1}. ${m.role==='user'?'User':'ChatGPT'}\n\n${raw?(m.original_markdown??m.markdown??m.text??''):((md?m.markdown:m.text)||m.markdown||'')}`).join('\n\n---\n\n')+'\n';
}
export function filename(c,format){return (c.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/[. ]+$/g,'').slice(0,100)||'ChatGPT')+'-'+c.exported_at.slice(0,10)+(format==='md-raw'?'-raw.md':'.'+format);}
// Optional offline import of official ChatGPT conversations.json, never raw credential data.
export function fromArchive(item){
  if(!item||typeof item.mapping!=='object'||!item.mapping||!item.current_node)throw Error('Missing mapping/current_node');
  const path=[],seen=new Set();let id=item.current_node;const warnings=new Set();
  while(id!=null){if(seen.has(id))throw Error('Conversation mapping contains a cycle');seen.add(id);if(!Object.hasOwn(item.mapping,id))throw Error('Conversation mapping is missing a parent');const n=item.mapping[id];if(!n||!Object.hasOwn(n,'parent'))throw Error('Invalid conversation node');path.push(n);id=n.parent;}
  const messages=[];
  for(const n of path.reverse()){const m=n.message;if(!m||!['user','assistant'].includes(m.author?.role)||m.metadata?.is_visually_hidden_from_conversation||m.metadata?.is_user_system_message||m.metadata?.is_hidden||m.metadata?.is_internal||m.metadata?.is_reasoning||m.channel!=null&&m.channel!=='final')continue;if(m.recipient&&m.recipient!=='all')continue;if(m.content?.content_type&&!['text','multimodal_text'].includes(m.content.content_type)){warnings.add('Unsupported content type omitted.');continue;}const parts=m.content?.parts;let content='';if(Array.isArray(parts)){content=parts.map(p=>{if(typeof p==='string')return p;warnings.add('Non-text content omitted.');return '[Non-text content omitted]';}).join('\n');}else if(typeof m.content?.text==='string'&&m.content.content_type==='text')content=m.content.text;else{warnings.add('Unsupported content type omitted.');continue;}messages.push({id:m.id||n.id||null,role:m.author.role,markdown:content,text:content});}
  warnings.add('Validated active parent chain of the supplied archive only; does not establish that the archive is current or that all UI content is included.');
  return {schema:'astor.conversation.v1',title:String(item.title||'ChatGPT'),url:'',exported_at:new Date().toISOString(),source:'official_archive',completeness:'archive_active_chain_validated',warnings:[...warnings],messages};
}
