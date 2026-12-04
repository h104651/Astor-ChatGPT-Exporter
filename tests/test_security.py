import json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'extension'
m=json.loads((root/'manifest.json').read_text())
assert set(m['permissions'])=={'activeTab','scripting'}
for k in ('host_permissions','optional_host_permissions','background','content_scripts','update_url','externally_connectable','web_accessible_resources'):
    assert k not in m,k
assert "connect-src 'none'" in m['content_security_policy']['extension_pages']
for f in root.glob('*.js'):
    s=f.read_text()
    assert not re.search(r'\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon|eval|Function)\s*\(',s),f
    assert not re.search(r'\b(?:chrome\.cookies|chrome\.storage|localStorage|sessionStorage|document\.cookie|indexedDB)\b',s),f
    assert not re.search(r'\.(?:innerHTML|outerHTML)\s*=',s),f
    calls=re.findall(r'\bfetch\s*\(',s)
    if f.name=='session-api.js':
        assert len(calls)==1
        for v in ("const origin='https://chatgpt.com'", "method:'GET'", "mode:'same-origin'", "credentials:'same-origin'", "redirect:'error'", "cache:'no-store'", "target.origin!==origin", "response.url!==target.href", "finally{token='';controller.abort()", "target.pathname==='/api/auth/session'&&!authenticated"):
            assert v in s,v
        assert 'console.' not in s
    else:
        assert not calls,f
        assert not re.search(r'\b(?:accessToken|Authorization)\b',s),f
print('PASS: exact permissions, local popup CSP, single guarded network call site, no persistence or logging')
