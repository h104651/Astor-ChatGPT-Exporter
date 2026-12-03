from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'extension/collector.js').read_text().replace('export async function','async function',1)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=browser.new_page()
    requests=[]
    page.on('request',lambda r:requests.append(r.url))
    page.set_content(r'''<!doctype html><title>測試會話 - ChatGPT</title><main><div id="sc" style="height:600px;overflow:auto"><div id="sp" style="height:30000px;position:relative"></div></div></main><script>
const sc=document.getElementById('sc'),sp=document.getElementById('sp');
function render(){const first=Math.max(0,Math.floor(sc.scrollTop/30)-3),last=Math.min(1000,first+32);sp.replaceChildren();for(let i=first;i<last;i++){const turn=document.createElement('article');turn.dataset.testid='conversation-turn-'+(i+1);turn.style.cssText=`position:absolute;top:${i*30}px;height:30px;width:100%`;const m=document.createElement('div');m.dataset.messageAuthorRole=i%2?'assistant':'user';m.dataset.messageId='synthetic-'+i;const b=document.createElement('div');b.className='markdown';b.innerHTML=i===5?'<p>繁體中文 <a href="https://example.org/a">link</a></p><pre><code class="language-js">const x = 1;\n  x;</code></pre><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>':`<p>Message ${i}</p>`;m.append(b);turn.append(m);sp.append(turn);}}sc.addEventListener('scroll',render);sc.scrollTop=29400;render();</script>''')
    requests.clear()
    data=page.evaluate('(async()=>{const location=new URL("https://chatgpt.com/c/synthetic-test");'+source+';return await collectConversation()})()')
    assert len(data['messages'])==1000,len(data['messages'])
    assert [m['id'] for m in data['messages']]==[f'synthetic-{i}' for i in range(1000)]
    assert data['scan']['reached_top'] and data['scan']['reached_bottom'],data['scan']
    assert data['completeness']=='unverified'
    md=data['messages'][5]['markdown'];assert '繁體中文' in md and '[link](https://example.org/a)' in md and '```js\nconst x = 1;\n  x;' in md and '| A | B |' in md,md
    assert page.evaluate('document.getElementById("sc").scrollTop')==29400
    assert requests==[],requests
    print('PASS: 1000 virtualized messages; order, dedup, Chinese, code, table, link, scroll restore; 0 observed network requests')
    browser.close()
