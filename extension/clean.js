// Local-only plain-text projection of known presentation markup. Never evaluate expressions.
const layout=new Set('card box row col grid grid-item flow flow-item carousel carousel-item table table-row table-cell table-section list list-item pressable popover popover-trigger popover-content'.split(' '));
const prose=new Set('text caption title badge label bold italic underline strikethrough blockquote'.split(' '));
const decoration=new Set('icon divider spacer rect path circle line polygon polyline ellipse'.split(' '));
const known=new Set([...layout,...prose,...decoration,'svg','Link','Cite','FileCite','MemoryCite','Entity','AsyncImage','AsyncImageGroup','AsyncVideo','button','CodeBlock','WritingBlock','escape']);
function tagAt(s,i){
  const m=/^<(\/?)([A-Za-z][\w-]*)(?=[\s/>])/.exec(s.slice(i));if(!m)return null;
  let q='',depth=0,escaped=false;
  for(let j=i+m[0].length;j<s.length&&j-i<65536;j++){
    const c=s[j];if(q){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c===q)q='';continue;}
    if(c==='"'||c==="'"||c==='`'){q=c;continue;}
    if(c==='{')depth++;else if(c==='}')depth--;else if(c==='>'&&depth===0)return {name:m[2],close:!!m[1],self:/\/\s*>$/.test(s.slice(i,j+1)),raw:s.slice(i,j+1),end:j+1};
  }return null;
}
function literal(tag,name){const re=new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"\\n]*)"|\'([^\'\\n]*)\')');const m=re.exec(tag);return m?(m[1]??m[2]):'';}
function safeUrl(s){if(s.includes('|')||!/^https?:\/\/[^\s<>"'()\\]+$/i.test(s))return '';try{const u=new URL(s);return u.username||u.password?'':s;}catch{return '';}}
function fenced(s,lang=''){const n=Math.max(3,...Array.from(s.matchAll(/`+/g),m=>m[0].length+1));const f='`'.repeat(n);return '\n\n'+f+(/^[\w+-]+$/.test(lang)?lang:'')+'\n'+s.replace(/^\n|\n$/g,'')+'\n'+f+'\n\n';}
// Collapse redundant blank lines only in successfully projected prose; never
// touch plain unprojected messages, fenced code, quoted or indented code regions.
export function compactProjectedWhitespace(s){
  const lines=s.split('\n'),out=[];let fence=null,inlineRun=0,removed=0;
  const quoteLine=l=>/^[ \t]*>/.test(l),indented=l=>/^(?: {4}|\t)/.test(l);
  for(let i=0;i<lines.length;){
    const line=lines[i];
    const fm=/^(?:[ \t]*> ?)*[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
    if(fm){
      if(!fence)fence={ch:fm[1][0],n:fm[1].length};
      else if(fm[1][0]===fence.ch&&fm[1].length>=fence.n&&!fm[2].trim())fence=null;
      out.push(line);i++;continue;
    }
    if(fence){out.push(line);i++;continue;}
    if(line.trim()){
      // A Markdown inline code span may cross physical lines. If uncertain,
      // keep all whitespace until an equal-length closing delimiter.
      if(!indented(line)&&!quoteLine(line)){
        for(const match of line.matchAll(/`+/g)){
          let backslashes=0;for(let j=match.index-1;j>=0&&line[j]==='\\';j--)backslashes++;
          if(backslashes%2)continue;
          if(!inlineRun)inlineRun=match[0].length;
          else if(inlineRun===match[0].length)inlineRun=0;
        }
      }
      out.push(line);i++;continue;
    }
    if(inlineRun){out.push(line);i++;continue;}
    let j=i+1;while(j<lines.length&&!lines[j].trim())j++;
    const prev=lines[i-1]||'',next=lines[j]||'';
    if(indented(prev)||indented(next)||quoteLine(prev)||quoteLine(next)){for(let k=i;k<j;k++)out.push(lines[k]);}
    else {out.push('');removed+=j-i-1;}
    i=j;
  }
  return {markdown:out.join('\n'),removed};
}
function sourceMap(sources){
  const map=new Map();
  if(!Array.isArray(sources))return map;
  for(const s of sources){
    if(!s||typeof s.id!=='string'||!s.id||!safeUrl(s.url||''))continue;
    if(map.has(s.id)&&map.get(s.id)!==s.url)map.set(s.id,null);
    else if(!map.has(s.id))map.set(s.id,s.url);
  }
  return map;
}
function citationIds(tag){
  const one=literal(tag,'ref');if(one)return [one];
  const list=/\brefs\s*=\s*\{\s*(\[[^\r\n]{0,8192}\])\s*\}/.exec(tag);
  if(!list)return [];
  try{
    const ids=JSON.parse(list[1]);
    return Array.isArray(ids)&&ids.length<=128&&ids.every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x))?[...new Set(ids)]:[];
  }catch{return [];}
}
export function cleanAssistantMarkdown(s,sources=[]){
  const stats={converted_tags:0,unresolved_references:0,unresolved_dynamic:0,unresolved_media:0,unresolved_markup:0,resolved_references:0,compacted_blank_lines:0};
  const literalBlock=raw=>{const ticks='`'.repeat(Math.max(1,...Array.from(raw.matchAll(/`+/g),m=>m[0].length+1)));return ticks+' '+raw.replace(/[\r\n]+/g,' ').replace(/\|/g,'\\|')+' '+ticks;};
  const warnings=new Set(),refs=sourceMap(sources);let out='',i=0,stack=[];
  // Protect user-visible code and literal Markdown. No generic HTML stripping.
  while(i<s.length){
    const rest=s.slice(i);
    if((i===0||s[i-1]==='\n')){
      const fm=/^[ \t]*(`{3,}|~{3,})[^\n]*(?:\n|$)/.exec(rest);
      if(fm){const ch=fm[1][0],n=fm[1].length;const endRe=new RegExp('^[ \\t]*'+ch+'{'+n+',}[ \\t]*(?:\\n|$)','m');const tail=rest.slice(fm[0].length),end=endRe.exec(tail);const count=end?fm[0].length+end.index+end[0].length:rest.length;out+=rest.slice(0,count);i+=count;continue;}
    }
    if(s[i]==='`'){const run=/^`+/.exec(rest)[0];let end=i+run.length;for(;;){end=s.indexOf(run,end);if(end<0)break;if(s[end-1]!=='`'&&s[end+run.length]!=='`')break;end+=run.length;}if(end>=0){out+=s.slice(i,end+run.length);i=end+run.length;continue;}out+=run;i+=run.length;continue;}
    if(s[i]==='\\'&&s[i+1]==='<'){out+=s.slice(i,i+2);i+=2;continue;}
    // Unknown dynamic display logic cannot be evaluated by the exporter.
    if(/^\{#(?:each|if)\b/.test(rest)){
      stats.unresolved_dynamic++;
      const type=/^\{#(each|if)\b/.exec(rest)[1],close='{/'+type+'}',end=s.indexOf(close,i);
      const startLine=s.lastIndexOf('\n',i-1)+1;
      // Preserve simple balanced blocks verbatim in a text fence. Nested,
      // ambiguous, inline table or truncated blocks retain the entire message.
      if(end<0||/\{[#/](?:each|if)\b/.test(s.slice(i+2,end))||/^\s*\|/.test(s.slice(startLine,i))){stats.unresolved_markup++;break;}
      const endAt=end+close.length;out+=fenced(s.slice(i,endAt),'text');i=endAt;continue;
    }
    if(s[i]!=='<'){const next=/[<`{\\\n]/g;next.lastIndex=i+1;const end=next.exec(s)?.index??s.length;out+=s.slice(i,end);i=end;continue;}
    const t=tagAt(s,i);if(!t||!known.has(t.name)){out+=s[i++];continue;}
    const {name,raw}=t;
    const lineStart=s.lastIndexOf('\n',i-1)+1;
    const inTable=/^\s*\|/.test(s.slice(lineStart,i));
    if(!t.close&&(name==='CodeBlock'||name==='WritingBlock'||name==='escape')){
      const close='</'+name+'>',end=s.indexOf(close,t.end);
      if(end<0){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
      const body=s.slice(t.end,end);out+=name==='CodeBlock'?fenced(body,literal(raw,'language')):body;stats.converted_tags+=2;i=end+close.length;continue;
    }
    if(['Cite','FileCite','MemoryCite'].includes(name)&&t.self){stats.converted_tags++;if(name!=='MemoryCite'){
        const ids=name==='Cite'?citationIds(raw):[];
        const missing=[];
        for(const ref of ids){const url=refs.get(ref);if(url){stats.resolved_references++;out+=' [來源]('+url+')';}else missing.push(ref);}
        if(!ids.length||missing.length){stats.unresolved_references+=missing.length||1;out+=' [來源未還原] '+literalBlock(raw);}
      }i=t.end;continue;}
    if(['AsyncImage','AsyncImageGroup','AsyncVideo'].includes(name)&&t.self){const label=literal(raw,'alt')||literal(raw,'query');out+='\n[媒體未匯出'+(label?'：'+label:'')+']\n';stats.unresolved_media++;stats.converted_tags++;i=t.end;continue;}
    if(name==='Entity'&&t.self){const value=literal(raw,'value');if(value)out+=value;else{out+=raw;stats.unresolved_markup++;}stats.converted_tags++;i=t.end;continue;}
    if(decoration.has(name)&&t.self){if(name==='divider')out+='\n';if(name==='icon'){const label=literal(raw,'name');const symbol={'check-circle-filled':'✓','check-circle':'✓','check-square':'✓','check':'✓','x-circle':'✗','x':'✗','alert-triangle':'⚠','shield-alert':'⚠'}[label];if(symbol)out+=symbol;}stats.converted_tags++;i=t.end;continue;}
    if(t.self){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
    if(!t.close){
      // Don't transform lone literal tags: require a closing tag somewhere later.
      if(!s.includes('</'+name+'>',t.end)){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
      const explicit=literal(raw,'url')||literal(raw,'href')||(/\bonClick\s*=\s*\{\s*\(\s*\)\s*=>\s*[\w.]*openUrl\(\s*["']([^"']+)["']\s*\)\s*\}/.exec(raw)?.[1]||'');
      const bound=name==='Link'?/\burl\s*=\s*\{\s*([A-Za-z0-9_-]{1,128})\.url\.uri\s*\}/.exec(raw)?.[1]:'';
      const mapped=bound?refs.get(bound):'';
      const url=(name==='Link'||name==='button')?safeUrl(explicit||mapped||''):'';
      if(mapped&&url&&!explicit)stats.resolved_references++;
      if(inTable&&(layout.has(name)||name==='svg'||name==='CodeBlock'||name==='WritingBlock')){stats.unresolved_markup++;break;}
      stack.push({name,url,inTable});stats.converted_tags++;
      if(name==='Link'||name==='button'){if(url)out+='[';else if(name==='Link'||/openUrl/.test(raw)){stats.unresolved_references++;stack[stack.length-1].unresolved=explicit?'[unsupported destination]':raw;}}
      else if(name==='bold')out+='**';else if(name==='italic')out+='*';else if(!inTable&&(layout.has(name)||name==='svg'||name==='title'||name==='caption'))out+='\n';
    }else{
      const top=stack[stack.length-1];if(top?.name!==name){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
      stack.pop();stats.converted_tags++;
      if(top.url)out+=']('+top.url+')';else if(top.unresolved)out+=' [連結未還原] '+literalBlock(top.unresolved);else if(name==='bold')out+='**';else if(name==='italic')out+='*';else if(!top.inTable&&(layout.has(name)||name==='svg'||name==='title'||name==='caption'||name==='text'||name==='button'))out+='\n';
    }
    i=t.end;
  }
  if(stack.length)stats.unresolved_markup+=stack.length;
  // A structural mismatch can change meaning: use original for that entire message.
  if(stats.unresolved_markup){stats.converted_tags=0;stats.unresolved_references+=stats.resolved_references;stats.resolved_references=0;stats.compacted_blank_lines=0;warnings.add('Unrecognized, dynamic or unbalanced presentation markup retained verbatim.');return {markdown:s,stats,warnings:[...warnings],fallback:true};}
  if(stats.unresolved_dynamic)warnings.add('Dynamic display sections retained as literal text; not evaluated.');
  if(stats.unresolved_references)warnings.add('Some citation/link destinations were not available as literal URLs.');
  if(stats.unresolved_media)warnings.add('Media descriptions retained; media files not retrieved.');
  // Do not normalize whitespace globally; code and Markdown indentation matter.
  if(stats.converted_tags){const compact=compactProjectedWhitespace(out);out=compact.markdown;stats.compacted_blank_lines=compact.removed;}
  return {markdown:out,stats,warnings:[...warnings],fallback:false};
}
export function prepareExport(c){
  const quality={messages:c.messages.length,users:0,assistants:0,converted_messages:0,raw_fallback_messages:0,non_text_placeholders:0,converted_tags:0,unresolved_references:0,unresolved_dynamic:0,unresolved_media:0,unresolved_markup:0,resolved_references:0,compacted_blank_lines:0,ui_parity:'unverified',indicator_counts:'observed_lower_bounds'};
  const warnings=new Set(c.warnings||[]);
  const snapshot=c.ui_evidence;
  const evidence=new Map(),conflicts=new Set();
  if(snapshot?.status==='observed'&&Array.isArray(snapshot.messages)){
    for(const row of snapshot.messages){
      if(!row||typeof row.id!=='string'||typeof row.text!=='string'||conflicts.has(row.id))continue;
      if(evidence.has(row.id)){evidence.delete(row.id);conflicts.add(row.id);continue;}
      evidence.set(row.id,row);
    }
  }
  quality.mounted_evidence_status=snapshot?.status==='observed'?'observed':'not_available';
  quality.mounted_assistant_matches=0;quality.mounted_ambiguous=(Number.isInteger(snapshot?.ambiguous)?snapshot.ambiguous:0)+conflicts.size;
  quality.mounted_limited=Number.isInteger(snapshot?.limited)?snapshot.limited:0;
  quality.rendered_supplements=0;quality.observed_link_supplements=0;
  const messages=c.messages.map(m=>{
    const original=m.markdown??m.text??'';
    const capturedText=m.text??original;
    const raw=m.original_markdown??(c.source==='same_origin_session_api'?capturedText:original);
    quality.non_text_placeholders+=(original.match(/\[Non-text (?:part|content) omitted\]/g)||[]).length;
    if(m.role==='user'){quality.users++;return {...m,original_markdown:raw,original_text:m.original_text??capturedText};}
    quality.assistants++;
    let cleaned;
    try{if(original.length>2*1024*1024)throw Error('Projection size limit');cleaned=cleanAssistantMarkdown(original,m.sources);}
    catch{cleaned={markdown:original,stats:{unresolved_markup:1},warnings:['Presentation projection skipped safely; original text retained.'],fallback:true};}
    for(const [k,v] of Object.entries(cleaned.stats))quality[k]+=v;
    if(cleaned.fallback)quality.raw_fallback_messages++;
    if(cleaned.markdown!==original)quality.converted_messages++;
    cleaned.warnings.forEach(w=>warnings.add(w));
    const matched=evidence.get(m.id);
    let supplement;
    if(matched){
      quality.mounted_assistant_matches++;
      const addText=!!(cleaned.fallback||cleaned.stats.unresolved_dynamic||cleaned.stats.unresolved_markup);
      const links=(cleaned.stats.unresolved_references&&Array.isArray(matched.links)?matched.links:[])
        .filter(x=>x&&typeof x.label==='string'&&safeUrl(x.url||'')&&!cleaned.markdown.includes(x.url))
        .map(x=>({label:x.label,url:x.url}));
      if(addText||links.length){
        supplement={...(addText?{text:matched.text}:{}),links};
        if(addText)quality.rendered_supplements++;
        quality.observed_link_supplements+=links.length;
      }
    }
    return {...m,markdown:cleaned.markdown,text:cleaned.markdown,original_markdown:raw,original_text:m.original_text??capturedText,...(supplement?{rendered_supplement:supplement}:{})};
  });
  if(c.capture_stats){quality.non_text_parts=c.capture_stats.non_text_parts;quality.unsupported_records=c.capture_stats.unsupported_records;quality.empty_text_records=c.capture_stats.empty_text_records;}
  if(quality.rendered_supplements||quality.observed_link_supplements)warnings.add('Mounted-page supplements are additional observed text/links, not substitutes for original messages or proven citation mappings.');
  const {ui_evidence,...rest}=c;
  return {...rest,messages,quality,warnings:[...warnings]};
}
