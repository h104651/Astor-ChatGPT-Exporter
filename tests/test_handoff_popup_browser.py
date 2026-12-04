from pathlib import Path
from playwright.sync_api import sync_playwright
import json,hashlib,mimetypes,tempfile
ROOT=Path(__file__).resolve().parents[1]/'extension'
raw='## Research evidence\nCommit 0123456789abcdef0123456789abcdef01234567\n<Cite ref="turn1search0"/>'
capture={
 'title':'Synthetic handoff','url':'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',
 'exported_at':'2026-12-04T00:00:00Z','source':'same_origin_session_api','completeness':'api_active_chain_validated','warnings':[],
 'api':{'mode':'paginated_messages','pages':1,'requests':2,'received_bytes':1234,'page_turns':100,'size_adjustments':0},
 'messages':[{'id':'u','role':'user','text':'question','markdown':'question','created_at':100},{'id':'a','role':'assistant','text':raw,'markdown':'derived presentation','created_at':101}],
 'record_audit':{'schema':'astor.record-audit.v1','observed_records':3,'dispositions':{'exported_text':2,'unsupported_candidate':1},'unsupported_types':{'execution_output':1},'omissions':[{'page_from_latest':1,'record_in_page':2,'role':'assistant','content_type':'execution_output','category':'execution_result_candidate','reason':'unsupported_public_candidate_visibility_unverified'}]}
}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=b.new_page(accept_downloads=True)
 requests=[]
 page.on('request',lambda r:requests.append(r.url))
 def route(r):
  name=r.request.url.removeprefix('https://exporter.test/')
  f=ROOT/name
  if '/' in name or not f.is_file():
   r.abort()
   return
  r.fulfill(status=200,body=f.read_bytes(),content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
 page.route('https://exporter.test/**',route)
 page.add_init_script('''(()=>{const capture='''+json.dumps(capture)+''';window.chrome=window.chrome||{};chrome.tabs={query:async()=>[{id:1,url:capture.url}]};chrome.scripting={executeScript:async({func})=>[{result:func.name==='collectApiConversation'?capture:{status:'unavailable',messages:[]}}]};})()''')
 page.goto('https://exporter.test/popup.html')
 assert not page.locator('#advanced').evaluate('(e)=>e.open')
 assert not page.locator('#format').is_visible()
 assert page.locator('#format').input_value()=='handoff-jsonl'
 with page.expect_download() as quick:
  page.click('#quick')
 qd=quick.value
 assert qd.suggested_filename.endswith('-handoff.jsonl')
 page.wait_for_function("document.querySelector('#status').textContent.includes('Download initiated')")
 assert not page.locator('#advanced').evaluate('(e)=>e.open')
 page.locator('#advanced > summary').click()
 page.select_option('#format','handoff')
 with page.expect_download() as info:
  page.click('#save')
 dl=info.value
 with tempfile.TemporaryDirectory() as d:
  file=Path(d)/'handoff.json'
  dl.save_as(file)
  bundle=json.loads(file.read_text())
  assert dl.suggested_filename.endswith('-handoff.json'),dl.suggested_filename
  assert bundle['messages'][1]['body']==raw
  assert bundle['messages'][1]['sha256_utf8']==hashlib.sha256(raw.encode()).hexdigest()
  assert bundle['index'][1]['id']=='a'
  assert bundle['record_audit']['unsupported_types']=={'execution_output':1}
  assert bundle['tool_records']==[]
  assert bundle['manifest']['coverage']['tool_records']=='not_independently_verified_or_exported'
  assert bundle['integrity_digest']['algorithm']=='SHA-256'
  page.select_option('#format','handoff-jsonl')
  with page.expect_download() as nd:
   page.click('#save')
  dl2=nd.value
  target=Path(d)/'handoff.jsonl';dl2.save_as(target)
  records=[json.loads(line) for line in target.read_text().splitlines()]
  assert dl2.suggested_filename.endswith('-handoff.jsonl')
  assert records[0]['kind']=='header' and records[-1]['kind']=='end'
  assert [r['value']['body'] for r in records if r.get('kind')=='item' and r.get('name')=='messages']==['question',raw]
  quick_file=Path(d)/'quick.jsonl';qd.save_as(quick_file)
  quick_file_bytes=quick_file.read_bytes()
  assert quick_file_bytes==target.read_bytes(), 'One-click export must be byte-identical to advanced JSONL from same capture'
  assert 'API elapsed:' in page.locator('#diagnostics').text_content()
  page.select_option('#format','delta');page.set_input_files('#baseline',str(file))
  with page.expect_download() as dd:
   page.click('#save')
  dl3=dd.value;delta_file=Path(d)/'delta.json';dl3.save_as(delta_file)
  delta=json.loads(delta_file.read_text())
  assert dl3.suggested_filename.endswith('-delta.json')
  assert delta['counts']['unchanged']==2 and all(r['kind']=='reuse_row' for r in delta['operations'])
  page.select_option('#format','continuation')
  page.fill('#topic','Main research')
  semantic={'source_digest':bundle['integrity_digest']['sha256'],'primary_workstream_id':'main','workstreams':[{'id':'main','title':'Main research','claims':[{'field':'current_status','text':'Synthetic historical assertion','sources':[{'message_id':'a','body_sha256':bundle['messages'][1]['sha256_utf8'],'start_utf16':0,'end_utf16':10}]}]},{'id':'other','title':'Side discussion','claims':[]}]}
  semantic_file=Path(d)/'semantic.json';semantic_file.write_text(json.dumps(semantic))
  page.set_input_files('#semantic',str(semantic_file))
  with page.expect_download() as cd:
   page.click('#save')
  dl4=cd.value;cont_file=Path(d)/'continuation.json';dl4.save_as(cont_file)
  continuation=json.loads(cont_file.read_text())
  assert continuation['research_topic']['value']=='Main research'
  assert continuation['current_status'] is None
  assert continuation['semantic_handoff']['primary_workstream_id']=='main'
  assert continuation['semantic_handoff']['workstreams'][0]['claims'][0]['live_verification']=='NOT_PERFORMED'
  page.select_option('#format','evidence-jsonl')
  with page.expect_download() as ed:
   page.click('#save')
  dl5=ed.value;evidence_file=Path(d)/'evidence.jsonl';dl5.save_as(evidence_file)
  evidence=[json.loads(line) for line in evidence_file.read_text().splitlines()]
  assert dl5.suggested_filename.endswith('-evidence_index.jsonl')
  assert evidence[0]['schema']=='astor.evidence-jsonl.v1.1'
  assert any(r['kind']=='entries' and r['value']['type']=='commit' for r in evidence)
  assert any(r['kind']=='groups' for r in evidence)
 # A second quick click must never inherit the advanced semantic file/topic.
 page.locator('#advanced > summary').click()
 with page.expect_download() as again:
  page.click('#quick')
 with tempfile.TemporaryDirectory() as d:
  clean=Path(d)/'quick.jsonl';again.value.save_as(clean)
  assert clean.read_bytes()==quick_file_bytes
 # Inject failure; no download, preserve concise explicit error.
 page.evaluate("chrome.scripting.executeScript=async()=>[{result:{failure:{code:'API_RATE_LIMITED'}}}]")
 failures=[]
 page.on('download',lambda d:failures.append(d.suggested_filename))
 page.click('#quick')
 page.wait_for_function("document.querySelector('#status').textContent.includes('API_RATE_LIMITED')")
 assert not failures and not page.locator('#result').is_visible()
 assert all(x.startswith('https://exporter.test/') for x in requests),requests
 b.close()
 print('PASS: synthetic popup integration, actual AI Handoff download, exact original body/hash, classification report, no external traffic')
