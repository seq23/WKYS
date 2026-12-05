#!/usr/bin/env python3
"""Private synthetic Alex P1.6 browser acceptance; never calls live providers.
Run: python -m playwright install chromium
     python scripts/p1-6-browser-smoke.py --evidence-dir ./alex-acceptance-evidence
All API requests are blocked; do not run against production. Results are not payments/eligibility approval.
"""
import argparse
import json
from contextlib import contextmanager
from datetime import datetime,timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):pass
@contextmanager
def serve():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'public')))
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    try:yield f'http://127.0.0.1:{server.server_port}'
    finally:server.shutdown();server.server_close();thread.join(timeout=3)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--evidence-dir',default='alex-acceptance-evidence');ap.add_argument('--chromium',default=None);args=ap.parse_args()
    output=Path(args.evidence_dir).resolve();output.mkdir(parents=True,exist_ok=True)
    report={'phase':'P1.6','timestamp':datetime.now(timezone.utc).isoformat(),'status':'FAIL','checks':[],'provider_calls_allowed':False,'data':'synthetic only'}
    try:
        from playwright.sync_api import sync_playwright
        with serve() as base,sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True,**({'executable_path':args.chromium} if args.chromium else {}))
            try:
                for width in [1440,390]:
                    page=browser.new_page(viewport={'width':width,'height':850});requests=[]
                    def block(route):
                        requests.append(route.request.url)
                        route.fulfill(status=503,content_type='application/json',body='{"ok":false,"fallback":true}')
                    page.route('**/api/**',block)
                    page.goto(base+'/',wait_until='domcontentloaded',timeout=20000)
                    page.locator('[data-alex-toggle]').click()
                    assert page.locator('[data-alex-panel]').is_visible()
                    assert page.locator('[data-alex-panel] button[type=submit]').count()==1
                    field=page.locator('#alex-message')
                    field.fill('I own one business. Build this for us and hand us the keys.');page.locator('[data-alex-panel] [data-alex-ai-send]').click()
                    assert page.locator('.alex-insight').is_visible()
                    assert page.locator('.alex-insight').get_by_text('transformation',exact=False).count()>0
                    assert page.locator('.alex-insight').get_by_text('No scope, eligibility, budget, quote or outcome is verified here.',exact=False).count()>0
                    assert page.locator('.alex-insight a[href*="30-day-ai-implementation"]').count()==1
                    field.fill('Multiple departments and complex legacy systems');page.locator('[data-alex-panel] [data-alex-ai-send]').click()
                    assert page.locator('.alex-insight a[href*="90-day-ai-engagement"]').count()==1
                    field.fill('Stop selling. No paid services.');page.locator('[data-alex-panel] [data-alex-ai-send]').click()
                    assert page.locator('.alex-insight .alex-insight-cta').count()==0
                    page.locator('[data-alex-reset]').click()
                    assert page.locator('.alex-insight').is_hidden()
                    assert any(url.endswith('/api/concierge') for url in requests), 'AI submit must call advisor endpoint'
                    field.fill('How can AI help an accounting firm?');page.locator('[data-alex-panel] [data-alex-ai-send]').click()
                    page.wait_for_function("!document.querySelector('[data-alex-panel] [data-alex-ai-send]').disabled")
                    assert any(url.endswith('/api/concierge') for url in requests), 'AI submit must call advisor endpoint'
                    assert not any(url.endswith('/api/concierge-metrics') for url in requests)
                    if width==390:assert page.locator('[data-alex-panel]').evaluate('(el)=>el.getBoundingClientRect().right')<=395
                    page.screenshot(path=str(output/f'alex-{width}.png'),animations='disabled')
                    report['checks'].append(f'Widget fit/Partnership/opt-out/reset/no-provider, width {width}px')
                    page.close()
                page=browser.new_page();page.route('**/api/**',lambda route:route.fulfill(status=503,body='{}'))
                page.goto(base+'/ai-opportunity-assessment',wait_until='domcontentloaded')
                page.locator('#presales-question').fill('I am the CFO of a department and want a plan to implement ourselves')
                page.locator('#presales-question-form [data-alex-ai-send]').click()
                assert page.locator('.inline-alex-insight').is_visible()
                assert page.locator('.inline-alex-insight a[href*="ai-opportunity-assessment"]').count()==1
                report['checks'].append('Inline advisor shares same bounded pricing/consent/fit model')
                page.close()
                report['status']='PASS'
            finally:browser.close()
    except Exception as exc:report['error']=type(exc).__name__+': '+str(exc)[:350]
    (output/'receipt.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2));return 0 if report['status']=='PASS' else 1
if __name__=='__main__':raise SystemExit(main())
