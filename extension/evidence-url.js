// Lexical URL spans only, not a Markdown renderer. Exact UTF-16 source spans.
// Balanced parens support URLs such as wiki/Foo_(bar). Unmatched closing
// brackets and CJK sentence punctuation terminate a bare destination.
export function scanUrls(line){
  const found=[],starts=/https?:\/\//gi;
  let m;
  while((m=starts.exec(line))){
    const start=m.index;
    const prefix=line.slice(0,start);
    const angle=prefix.endsWith('<'),markdown=angle||/\]\([ \t]*$/.test(prefix);
    let i=starts.lastIndex,depth=0,open=[],square=false;
    const hostStart=i;
    if(line[i]==='['){
      const close=line.indexOf(']',i+1);
      if(close>i&&/^[a-f0-9:.]+$/i.test(line.slice(i+1,close))){i=close+1;square=true;}
    }
    while(i<line.length){
      const ch=line[i];
      if(/\s|[<>"'\x60]/u.test(ch)||/[\u3000，。；、！？：（）【】「」『』《》]/u.test(ch))break;
      if(ch==='['||ch===']')break;
      if(ch==='\\'){
        // Markdown escapes for parentheses are part of the source span;
        // unescape only the normalized destination, never the source.
        if(markdown&&/[()]/.test(line[i+1]||'')){i+=2;continue;}
        break;
      }
      if(ch==='('){open.push(i);depth++;}
      if(ch===')'){if(depth===0)break;open.pop();depth--;}
      i++;
    }
    if(depth)i=open[0]; // unmatched opener is ambiguous, not a URL suffix
    if(!markdown)while(i>hostStart&&/[.,;:!?]/.test(line[i-1]))i--;
    if(i<=hostStart||square&&i<=hostStart+2)continue;
    const source=line.slice(start,i),value=markdown?source.replace(/\\([()])/g,'$1'):source;
    try{
      const u=new URL(value);
      if(!/^https?:$/.test(u.protocol)||!u.hostname||u.username||u.password||/[\s<>"'\\]/.test(value))continue;
      found.push({start,end:i,source,value,normalized:u.href});
      starts.lastIndex=i;
    }catch{}
  }
  return found;
}
