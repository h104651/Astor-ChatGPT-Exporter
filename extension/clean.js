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
function safeUrl(s){if(!/^https?:\/\/[^\s<>"'()\\]+$/i.test(s))return '';try{const u=new URL(s);return u.username||u.password?'':s;}catch{return '';}}
function fenced(s,lang=''){const n=Math.max(3,...Array.from(s.matchAll(/`+/g),m=>m[0].length+1));const f='`'.repeat(n);return '\n\n'+f+(/^[\w+-]+$/.test(lang)?lang:'')+'\n'+s.replace(/^\n|\n$/g,'')+'\n'+f+'\n\n';}
export function cleanAssistantMarkdown(s){
  const stats={converted_tags:0,unresolved_references:0,unresolved_dynamic:0,unresolved_media:0,unresolved_markup:0};
  const literalBlock=raw=>{const ticks='`'.repeat(Math.max(1,...Array.from(raw.matchAll(/`+/g),m=>m[0].length+1)));return ticks+' '+raw.replace(/[\r\n]+/g,' ').replace(/\|/g,'\\|')+' '+ticks;};
  const warnings=new Set();let out='',i=0,stack=[];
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
      stats.unresolved_dynamic++;stats.unresolved_markup++;break;
    }
    if(s[i]!=='<'){const next=/[<`{\\\n]/g;next.lastIndex=i+1;const end=next.exec(s)?.index??s.length;out+=s.slice(i,end);i=end;continue;}
    const t=tagAt(s,i);if(!t||!known.has(t.name)){out+=s[i++];continue;}
    const {name,raw}=t;
    if(!t.close&&(name==='CodeBlock'||name==='WritingBlock'||name==='escape')){
      const close='</'+name+'>',end=s.indexOf(close,t.end);
      if(end<0){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
      const body=s.slice(t.end,end);out+=name==='CodeBlock'?fenced(body,literal(raw,'language')):body;stats.converted_tags+=2;i=end+close.length;continue;
    }
    if(['Cite','FileCite','MemoryCite'].includes(name)&&t.self){stats.converted_tags++;if(name!=='MemoryCite'){stats.unresolved_references++;out+=' [來源未還原] '+literalBlock(raw);}i=t.end;continue;}
    if(['AsyncImage','AsyncImageGroup','AsyncVideo'].includes(name)&&t.self){const label=literal(raw,'alt')||literal(raw,'query');out+='\n[媒體未匯出'+(label?'：'+label:'')+']\n';stats.unresolved_media++;stats.converted_tags++;i=t.end;continue;}
    if(name==='Entity'&&t.self){const value=literal(raw,'value');if(value)out+=value;else{out+=raw;stats.unresolved_markup++;}stats.converted_tags++;i=t.end;continue;}
    if(decoration.has(name)&&t.self){if(name==='divider')out+='\n';if(name==='icon'){const label=literal(raw,'name');const symbol={'check-circle-filled':'✓','check-circle':'✓','check-square':'✓','check':'✓','x-circle':'✗','x':'✗','alert-triangle':'⚠','shield-alert':'⚠'}[label];if(symbol)out+=symbol;}stats.converted_tags++;i=t.end;continue;}
    if(t.self){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
    if(!t.close){
      // Don't transform lone literal tags: require a closing tag somewhere later.
      if(!s.includes('</'+name+'>',t.end)){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
      const url=(name==='Link'||name==='button')?safeUrl(literal(raw,'url')||literal(raw,'href')||(/\bonClick\s*=\s*\{\s*\(\s*\)\s*=>\s*[\w.]*openUrl\(\s*["']([^"']+)["']\s*\)\s*\}/.exec(raw)?.[1]||'')):'';
      stack.push({name,url});stats.converted_tags++;
      if(name==='Link'||name==='button'){if(url)out+='[';else if(name==='Link'||/openUrl/.test(raw)){stats.unresolved_references++;stack[stack.length-1].unresolved=literal(raw,'url')||literal(raw,'href')?'[unsupported destination]':raw;}}
      else if(name==='bold')out+='**';else if(name==='italic')out+='*';else if(layout.has(name)||name==='svg'||name==='title'||name==='caption')out+='\n';
    }else{
      const top=stack[stack.length-1];if(top?.name!==name){out+=raw;stats.unresolved_markup++;i=t.end;continue;}
      stack.pop();stats.converted_tags++;
      if(top.url)out+=']('+top.url+')';else if(top.unresolved)out+=' [連結未還原] '+literalBlock(top.unresolved);else if(name==='bold')out+='**';else if(name==='italic')out+='*';else if(layout.has(name)||name==='svg'||name==='title'||name==='caption'||name==='text'||name==='button')out+='\n';
    }
    i=t.end;
  }
  if(stack.length)stats.unresolved_markup+=stack.length;
  // A structural mismatch can change meaning: use original for that entire message.
  if(stats.unresolved_markup){stats.converted_tags=0;warnings.add('Unrecognized, dynamic or unbalanced presentation markup retained verbatim.');return {markdown:s,stats,warnings:[...warnings],fallback:true};}
  if(stats.unresolved_dynamic)warnings.add('Dynamic display sections retained as literal text; not evaluated.');
  if(stats.unresolved_references)warnings.add('Some citation/link destinations were not available as literal URLs.');
  if(stats.unresolved_media)warnings.add('Media descriptions retained; media files not retrieved.');
  // Do not normalize whitespace globally; code and Markdown indentation matter.
  return {markdown:out,stats,warnings:[...warnings],fallback:false};
}
export function prepareExport(c){
  const quality={messages:c.messages.length,users:0,assistants:0,converted_messages:0,raw_fallback_messages:0,non_text_placeholders:0,converted_tags:0,unresolved_references:0,unresolved_dynamic:0,unresolved_media:0,unresolved_markup:0,ui_parity:'unverified',indicator_counts:'observed_lower_bounds'};
  const warnings=new Set(c.warnings||[]);
  const messages=c.messages.map(m=>{
    const original=m.markdown??m.text??'';
    const capturedText=m.text??original;
    const raw=m.original_markdown??(c.source==='same_origin_session_api'?capturedText:original);
    quality.non_text_placeholders+=(original.match(/\[Non-text (?:part|content) omitted\]/g)||[]).length;
    if(m.role==='user'){quality.users++;return {...m,original_markdown:raw,original_text:m.original_text??capturedText};}
    quality.assistants++;
    let cleaned;
    try{if(original.length>2*1024*1024)throw Error('Projection size limit');cleaned=cleanAssistantMarkdown(original);}
    catch{cleaned={markdown:original,stats:{unresolved_markup:1},warnings:['Presentation projection skipped safely; original text retained.'],fallback:true};}
    for(const [k,v] of Object.entries(cleaned.stats))quality[k]+=v;
    if(cleaned.fallback)quality.raw_fallback_messages++;
    if(cleaned.markdown!==original)quality.converted_messages++;
    cleaned.warnings.forEach(w=>warnings.add(w));
    return {...m,markdown:cleaned.markdown,text:cleaned.markdown,original_markdown:raw,original_text:m.original_text??capturedText};
  });
  return {...c,messages,quality,warnings:[...warnings]};
}
