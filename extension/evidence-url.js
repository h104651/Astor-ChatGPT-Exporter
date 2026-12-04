// Lexical URL spans only, not a Markdown renderer. Exact UTF-16 source spans.
// Explicit destinations preserve legal URL punctuation; bare URLs stop at
// obvious sentence/Markdown boundaries. Ambiguous plain text is not guessed.
export function scanUrls(line){
  const found=[],starts=/https?:\/\//gi;
  let m;
  while((m=starts.exec(line))){
    const start=m.index;
    let before=start-1;while(before>=0&&/[ \t]/.test(line[before]))before--;
    const angle=line[start-1]==='<',markdown=angle||line[before]==='('&&line[before-1]===']';
    const emphasis=markdown?'':(/(?:\*\*|__|~~|\*|_)$/.exec(line.slice(Math.max(0,start-2),start))?.[0]||'');
    let i=starts.lastIndex,open=[],square=false;
    const hostStart=i;
    if(line[i]==='['){
      const close=line.indexOf(']',i+1);
      if(close>i&&/^[a-f0-9:.]+$/i.test(line.slice(i+1,close))){i=close+1;square=true;}
    }
    while(i<line.length){
      const ch=line[i];
      if(/\s|[<>"'\x60]/u.test(ch))break;
      if(!markdown&&/[\u3000，。；、！？：（）【】「」『』《》]/u.test(ch))break;
      if(!markdown&&(ch==='['||ch===']'))break;
      if(!markdown&&/[,;]/.test(ch)&&/^https?:\/\//i.test(line.slice(i+1,i+9)))break;
      if(ch==='\\'){
        if(markdown&&/[()]/.test(line[i+1]||'')){i+=2;continue;}
        break;
      }
      if(!angle){
        if(ch==='(')open.push(i);
        if(ch===')'){if(!open.length)break;open.pop();}
      }
      i++;
    }
    if(open.length)i=open[0];
    if(!markdown){
      // Only strip Markdown emphasis when there is a corresponding opener.
      while(i>hostStart&&/[.,;:!?]/.test(line[i-1]))i--;
      if(emphasis&&line.slice(i-emphasis.length,i)===emphasis)i-=emphasis.length;
    }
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
