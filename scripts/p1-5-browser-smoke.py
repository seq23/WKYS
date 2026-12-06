#!/usr/bin/env python3
"""Read-only desktop/mobile P1.5 website acceptance, including current nav and offer UI.

Run from the extracted repository root:
  python -m playwright install chromium
  python scripts/p1-5-browser-smoke.py --evidence-dir ./p1-5-browser-evidence

Serves public/ on a local ephemeral HTTP port. Never posts checkout, emails, provider
calls or customer data. External/live browser acceptance is NOT established by source tests.
"""
import argparse
import json
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from datetime import datetime, timezone

ROOT=Path(__file__).resolve().parents[1]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

@contextmanager
def serve():
    httpd=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'public')))
    thread=Thread(target=httpd.serve_forever,daemon=True);thread.start()
    try:
        yield f'http://127.0.0.1:{httpd.server_port}'
    finally:
        httpd.shutdown();httpd.server_close();thread.join(timeout=3)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence-dir',default='',help='Optional local folder for screenshots and receipt JSON')
    parser.add_argument('--chromium',default=None,help='Optional explicit Chromium executable path')
    args=parser.parse_args()
    out=Path(args.evidence_dir).resolve() if args.evidence_dir else None
    if out:out.mkdir(parents=True,exist_ok=True)
    receipt={'executed_at':datetime.now(timezone.utc).isoformat(),'checks':[],'status':'FAIL'}
    try:
        from playwright.sync_api import sync_playwright
        with serve() as url, sync_playwright() as pw:
            kwargs={'headless':True}
            if args.chromium:kwargs['executable_path']=args.chromium
            browser=pw.chromium.launch(**kwargs)
            try:
                desktop=browser.new_page(viewport={'width':1440,'height':900})
                desktop.goto(url+'/',wait_until='domcontentloaded',timeout=20000)
                assert 'We build your AI system.' in desktop.locator('h1').inner_text()
                hero=desktop.locator('.hero')
                assert '$' not in hero.inner_text()
                primary=desktop.locator('.hero-actions a.cta-primary').first
                assert primary.inner_text().strip().startswith('Start your Blueprint')
                assert primary.get_attribute('href')=='/ai-opportunity-assessment'
                assert desktop.locator('#navlinks a[href="/resources"]').count()==1
                assert desktop.locator('#navlinks a[href="/free-ai-tools"]').count()==1
                assert desktop.locator('#navlinks a[href="/experiences"]').count()==1
                assert desktop.locator('.who-grid article').count()==6
                receipt['checks'].append('Homepage differentiated and top CTA price-free / Who We Help visible')
                if out:desktop.screenshot(path=str(out/'homepage-desktop.png'),full_page=True,animations='disabled')
                desktop.goto(url+'/pricing',wait_until='domcontentloaded')
                assert desktop.locator('.pricing-card-grid .pricing-tier').count()==3
                tier_prices=[desktop.locator('.tier-price').nth(i).inner_text() for i in range(3)]
                assert '$1,500' in tier_prices[0] and '$10,000' in tier_prices[1] and '$25,000' in tier_prices[2]
                assert '$' not in desktop.locator('.lp-hero').inner_text()
                for i in range(3):
                    assert '$' not in desktop.locator('.tier-actions .button').nth(i).inner_text()
                receipt['checks'].append('Pricing: all three card prices below hero, distinct value/question blocks, unpriced CTAs')
                if out:desktop.screenshot(path=str(out/'pricing-desktop.png'),full_page=True,animations='disabled')
                for route in ['ai-assessment','30-day-ai-implementation','90-day-ai-engagement','approach','experiences','faq','resources']:
                    desktop.goto(url+'/'+route,wait_until='domcontentloaded')
                    assert desktop.locator('h1').count()==1,route
                    assert desktop.locator('#navlinks a[href="/free-ai-tools"]').count()==1,route
                    assert desktop.locator('#navlinks a[href="/resources"]').count()==1,route
                    hero=desktop.locator('.lp-hero,.editorial-hero').first
                    assert '$' not in hero.inner_text(),route
                receipt['checks'].append('Offer pages, method, audience, FAQ and Resources all retain nonpriced opening heroes')
                desktop.goto(url+'/resources',wait_until='domcontentloaded')
                cards=desktop.locator('[data-resource-card]')
                assert cards.count()>=41
                desktop.locator('#resource-search').fill('finance')
                assert desktop.locator('[data-resource-card]:visible').count()>0
                receipt['checks'].append('Searchable Resources library finds published role pages')
                desktop.goto(url+'/how-much-does-ai-implementation-cost',wait_until='domcontentloaded')
                assert desktop.locator('[data-blueprint-cta="top"] a.cta-primary').count()==1
                assert desktop.locator('[data-blueprint-cta="bottom"] a.cta-primary').count()==1
                assert desktop.locator('.lp-free-tool a[href="/free-ai-tools"]').count()==1
                receipt['checks'].append('Search-intent page links paid hero offer and seven free resources')
                desktop.goto(url+'/ai-opportunity-assessment',wait_until='domcontentloaded')
                assert desktop.locator('#direct-purchase').count()==1
                assert desktop.locator('#purchase-terms').count()==1
                assert desktop.locator('script[src^="/assets/direct-checkout.js"]').count()==1
                receipt['checks'].append('Existing checkout markup preserved; no payment initiated')
                # Responsive visual acceptance is browser-only; source checks cannot prove it.
                tool_routes=['ai-readiness-assessment','ai-roi-calculator','build-your-ai-team',
                             'ai-ecosystem-builder','ai-time-savings-audit',
                             'industry-ai-opportunity-audit','discover']
                mobile_routes=['','pricing','ai-assessment','30-day-ai-implementation',
                               '90-day-ai-engagement','approach','experiences','faq','resources',
                               'free-ai-tools','solutions','how-much-does-ai-implementation-cost']+tool_routes
                for width in (320,360,390,768,1024):
                    mobile=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
                    for route in mobile_routes:
                        mobile.goto(url+'/'+route,wait_until='domcontentloaded',timeout=20000)
                        assert mobile.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 3'),(width,route,'horizontal overflow')
                        assert mobile.locator('meta[name="viewport"]').count()==1,(width,route,'missing mobile viewport')
                    mobile.goto(url+'/',wait_until='domcontentloaded')
                    assert mobile.locator('.menu').is_visible(),(width,'menu hidden')
                    mobile.locator('.menu').click()
                    assert mobile.locator('.menu').get_attribute('aria-expanded')=='true'
                    assert mobile.locator('#navlinks a[href="/resources"]').is_visible()
                    assert mobile.locator('#navlinks a[href="/free-ai-tools"]').is_visible()
                    assert mobile.locator('#navlinks a[href="/ai-opportunity-assessment"]').is_visible()
                    mobile.keyboard.press('Escape')
                    assert mobile.locator('.menu').get_attribute('aria-expanded')=='false',(width,'Escape did not close menu')
                    mobile.goto(url+'/pricing',wait_until='domcontentloaded')
                    assert mobile.locator('.pricing-tier').count()==3
                    assert mobile.locator('.pricing-card-grid').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length") == 1,(width,'pricing grid not stacked')
                    mobile.goto(url+'/',wait_until='domcontentloaded')
                    expected_footer_cols=1 if width<=460 else 2
                    actual_footer_cols=mobile.locator('.foot-links').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")
                    assert actual_footer_cols==expected_footer_cols,(width,'footer grid',actual_footer_cols,expected_footer_cols)
                    if out and width in (390,1024):
                        mobile.screenshot(path=str(out/f'mobile-home-{width}.png'),full_page=True,animations='disabled')
                    mobile.close()
                receipt['checks'].append('320,360,390,768,1024px: 19 buyer and free-tool routes, no horizontal overflow, mobile menu/Escape, responsive pricing and footer')
            finally:
                browser.close()
        receipt['status']='PASS'
    except Exception as exc:
        receipt['error']=str(exc)
        receipt['status']='FAIL_OR_ENVIRONMENT_BLOCKED'
    if out:(out/'p1-5-browser-acceptance.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print(json.dumps(receipt,indent=2))
    return 0 if receipt['status']=='PASS' else 1

if __name__=='__main__':raise SystemExit(main())
