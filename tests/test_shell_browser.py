from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / 'extension/collector.js').read_text().replace('export async function', 'async function', 1)

def run(page, include_users, legacy=False):
    html = '<main>App Shell</main><div data-app-action-timeline-scroll style="height:400px;overflow:auto"><div data-chatgpt-conversation-selection-target data-rail-chat-transcript>'
    for i in range(3):
        html += f'<div data-turn-key="opaque-{i}">'
        if include_users:
            if legacy:
                html += f'<div data-message-author-role="user" data-message-id="u-{i}">重複問題</div>'
            else:
                html += '<div data-user-message-bubble><span aria-hidden="true">重複問題</span></div>'
        html += '<div data-chatgpt-assistant-response><div data-response-body><p>相同回答</p><pre><code>  a = 1</code></pre></div><button>Copy</button></div></div>'
    html += '</div></div><div data-turn-key="outside"><div data-user-message-bubble>outside</div><div data-chatgpt-assistant-response><div data-response-body>outside</div></div></div>'
    page.set_content(html)
    return page.evaluate('(async()=>{const location=new URL("https://chatgpt.com/c/synthetic");'+source+';return await collectConversation()})()')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
    page = browser.new_page()
    req = []
    page.on('request', lambda r: req.append(r.url))
    for legacy in (False, True):
        data = run(page, True, legacy)
        assert [m['role'] for m in data['messages']] == ['user','assistant']*3, data
        assert len({m['id'] for m in data['messages']}) == 6
        assert all('重複問題' in m['markdown'] for m in data['messages'] if m['role']=='user')
        assert all('相同回答' in m['markdown'] and '  a = 1' in m['markdown'] and 'Copy' not in m['markdown'] for m in data['messages'] if m['role']=='assistant')
        assert data['completeness']=='unverified'
    result=run(page, False)
    assert result['failure']['code']=='SHELL_ROLE_MISSING',result
    assert result['failure']['diagnostics']['observed_assistants']==3
    assert req==[],req
    print('PASS: observed transcript scope, both shell roles, legacy users, visible aria-hidden prompt text, opaque keys, missing-role guard, no observed requests')
    browser.close()
