import json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'extension'
m=json.loads((root/'manifest.json').read_text())
assert set(m['permissions'])=={'activeTab','scripting'}
for key in ('host_permissions','optional_host_permissions','background','content_scripts','update_url','externally_connectable','web_accessible_resources'):
    assert key not in m,key
assert "connect-src 'none'" in m['content_security_policy']['extension_pages']
for f in root.glob('*.js'):
    s=f.read_text()
    assert not re.search(r'\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon|eval|Function)\s*\(',s),f
    calls=re.findall(r'\bfetch\s*\(',s)
    if f.name=='session-api.js':
        assert len(calls)==1 and "const origin = 'https://chatgpt.com'" in s
        for v in ("method:'GET'", "mode:'same-origin'", "credentials:'same-origin'", "redirect:'error'", "cache:'no-store'", "response.url!==endpoint"):
            assert v in s,v
        assert '/api/auth/session' not in s and 'Authorization' not in s and 'accessToken' not in s
    else:
        assert not calls,f
    assert not re.search(r'\b(?:chrome\.cookies|chrome\.storage|localStorage|sessionStorage|document\.cookie|indexedDB)\b',s),f
    assert not re.search(r'\.(?:innerHTML|outerHTML)\s*=',s),f
print('PASS: manifest minimal permissions; no background, host permission, remote update; CSP; static network/storage/injection checks')
