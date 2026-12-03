from playwright.sync_api import sync_playwright
from pathlib import Path
source=(Path(__file__).resolve().parents[1]/'extension/session-api.js').read_text().replace('export async function','async function',1)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=b.new_page()
    requests=[]
    page.on('request',lambda r:requests.append(r.url))
    result=page.evaluate('''(async()=>{const id='12345678-1234-1234-1234-123456789abc', path='/c/'+id, origin='https://chatgpt.com', location={origin,pathname:path};const calls=[];const fetch=async(u,o)=>{calls.push({url:u,method:o.method,hasAuth:!!o.headers.Authorization});const data=u.endsWith('/api/auth/session')?{accessToken:'MOCK_ONLY_NO_REAL_CREDENTIAL'}:{conversation_id:id,messages:[{id:'u',author:{role:'user'},content:{content_type:'text',parts:['測試']}},{id:'a',author:{role:'assistant'},recipient:'all',content:{content_type:'text',parts:['完成']}}],page_info:{has_next_page:false,has_previous_page:false}};const r=new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});Object.defineProperty(r,'url',{value:u});return r;};'''+source+''';return {result:await collectApiConversation(path),calls};})()''')
    assert [m['markdown'] for m in result['result']['messages']]==['測試','完成'],result
    assert len(result['calls'])==2 and not result['calls'][0]['hasAuth'] and result['calls'][1]['hasAuth']
    assert 'MOCK_ONLY_NO_REAL_CREDENTIAL' not in str(result)
    assert not requests,requests
    print('PASS Chromium synthetic browser runtime + serialized function; 2 mocked requests; no real network requests')
    b.close()
