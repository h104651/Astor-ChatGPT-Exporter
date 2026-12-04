from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'extension/mounted-evidence.js').read_text().replace('export function','function',1)
cid='12345678-1234-1234-1234-123456789abc'
path='/c/'+cid
def block(mid,content,conversation=cid):
    return f'<div data-chatgpt-assistant-response><div data-response-body><div data-chatgpt-selection-conversation-id="{conversation}" data-chatgpt-selection-message-id="{mid}">{content}</div></div></div>'
html='<div data-rail-chat-transcript data-chatgpt-conversation-selection-target>'+block('a','<p>實際文字</p><a href="https://example.com/source">Source</a><a hidden href="https://example.com/hidden">PRIVATE_HIDDEN</a><a href="https://example.com/private?token=secret">Sensitive destination</a>')+block('b','first')+block('b','second')+block('c','PRIVATE_OTHER','different')+block('d','PRIVATE_UNMATCHED')+'</div>'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=b.new_page()
    requests=[]
    page.on('request',lambda r:requests.append(r.url))
    page.set_content(html)
    result=page.evaluate('(args)=>{const location={origin:"https://chatgpt.com",pathname:args.path};'+source+';return collectMountedEvidence(args.path,args.ids);}',{'path':path,'ids':['a','b','c']})
    assert result['status']=='observed',result
    assert [m['id'] for m in result['messages']]==['a'],result
    assert result['ambiguous']==1
    assert result['messages'][0]['links']==[{'label':'Source','url':'https://example.com/source'}],result
    assert '實際文字' in result['messages'][0]['text']
    assert 'PRIVATE_' not in str(result) and 'token=secret' not in str(result),result
    assert requests==[],requests
    b.close()
    print('PASS: exact mounted conversation/message match, ambiguous and hidden exclusion, safe visible links, no network')
