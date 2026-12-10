#!/usr/bin/env python3
"""Real Chromium against built UI, synthetic HTTP/Stripe/auth fixtures ONLY.
Default: local HTTP server. --intercept: serve every byte through Playwright routes
on a reserved synthetic HTTPS origin, with no network requests to any provider.
Run after npm run build. Requires Python Playwright and installed Chromium.
"""
import argparse
import json
import mimetypes
import os
import re
import subprocess
import tempfile
import threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs, unquote
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--intercept', action='store_true')
args = parser.parse_args()
REPO = Path(__file__).resolve().parent.parent
ROOT = REPO / 'public'
CLIENT = '11111111-1111-4111-8111-111111111111'
TERMS = '22222222-2222-4222-8222-222222222222'
TOKEN = 'synthetic.browser.token'
STRIPE = 'https://checkout.stripe.com/c/pay/cs_test_browser_fixture'
EMAIL = 'fixture@example.invalid'

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)
    def do_GET(self):
        p = urlsplit(self.path).path
        if p != '/' and '.' not in p.rsplit('/', 1)[-1] and (ROOT / (p.lstrip('/') + '.html')).is_file():
            self.path = p + '.html'
        super().do_GET()
    def log_message(self, *unused):
        pass

server = None
if args.intercept:
    origin = 'https://wkys-acceptance.invalid'
else:
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'

state = dict(revision=0, answers={}, status='intake', paid=False, claimed=False,
             terms_enabled=False, direct=[], profile=None, requests=[], stripe_seen=0,
             checkout_url='https://invalid.example/should-not-navigate', booking=False, submit_posts=0)
errors, unexpected, assertion_errors = [], [], []

def api(route, sample_dir):
    req = route.request
    u = urlsplit(req.url)
    path, query = u.path, parse_qs(u.query)
    data = req.post_data_json if req.method == 'POST' else None
    def out(value, status=200):
        route.fulfill(status=status, content_type='application/json', body=json.dumps(value))
    if path == '/api/funnel/terms':
        assert query == {'kind': ['assessment']}
        return out({'required':True,'checkout_enabled':state['terms_enabled'],'terms':{'id':TERMS,'version':1,'body':'Synthetic nonbinding assessment terms. No actual purchase.'}})
    if path == '/api/funnel/direct-checkout':
        assert data['email'] == EMAIL and data['name'] == 'Synthetic buyer'
        assert data['consent'] is True and data['terms_accept'] is True and data['terms_id'] == TERMS
        assert data['marketing'] is False and re.fullmatch('[0-9a-f]{64}',data['checkout_recovery_token'])
        assert data['attribution']['landing']=='/ai-opportunity-assessment' and data['attribution']['utm_source']=='fixture'
        assert state['profile'] is None, 'Direct purchase must not require a readiness profile'
        state['direct'].append(data)
        return out({'url':state['checkout_url']})
    if path == '/api/funnel/profile':
        state['profile'] = data
        return out({'ok':True})
    if path == '/api/funnel/marketing/preferences':
        return out({'ok':True})
    if path == '/api/funnel/direct-transformation/availability':
        return out({'enabled':False})
    if path == '/api/funnel/corporate-request/availability':
        # Real shape (functions/api/funnel/[[path]].js): procurement off in the synthetic run.
        return out({'enabled':False,'orders_issued_automatically':False})
    if path == '/api/scheduling':
        # Real shape (functions/api/scheduling.js) when SPRY_CAL_ENABLED is not 'true': no presales link.
        assert req.method == 'GET'
        return out({'error':'Scheduling unavailable'},404)
    if path == '/api/portal/login':
        assert data['email'] == EMAIL
        return out({'access_token':TOKEN,'expires_in':3600})
    if path == '/api/funnel/email-login':
        assert data['email']==EMAIL
        return out({'ok':True})
    if path == '/api/funnel/claim':
        assert req.headers.get('authorization')=='Bearer '+TOKEN
        state['claimed'] = state['paid']
        return out({'ok':True})
    if path == '/api/portal/clients':
        assert req.headers.get('authorization')=='Bearer '+TOKEN
        return out({'clients':[{'id':CLIENT,'name':'Synthetic tenant'}] if state['claimed'] else []})
    if path == '/api/portal/logout':
        return out({'ok':True})
    if path.startswith(('/api/portal/','/api/funnel/assessment','/api/fulfillment/')):
        assert req.headers.get('authorization')=='Bearer '+TOKEN and state['claimed'], path
    if path == '/api/portal/dashboard':
        assert query == {'client':[CLIENT]}
        return out({'client':{'id':CLIENT,'name':'Synthetic tenant','service_tier':'assessment','phase':'Assessment','progress_override':None},'systems':[],'milestones':[],'guides':[],'requests':state['requests']})
    if path == '/api/fulfillment/action':
        assert data['action']=='list'
        return out({'projects':[],'contracts':[],'publications':[]})
    if path == '/api/funnel/assessment':
        if req.method == 'POST':
            assert data['client_id']==CLIENT and data['revision']==state['revision']
            state['answers']=data['answers']; state['revision']+=1
            if data['submit']:
                state['submit_posts']+=1
                assert data['ai_consent'] and len(data['answers'])>=16
                assert data['answers']['automation_scope']=='multi_venture' and data['answers']['buyer_family']=='multi_venture'
                assert all(k in data['answers'] for k in ['venture_1','venture_2','venture_isolation','scope_boundary','approval_boundary'])
                assert 'personal_priorities' not in data['answers']
                state['status']='submitted'
            return out({'ok':True,'revision':state['revision'],'status':state['status']})
        assert query == {'client':[CLIENT]}
        published=state['status']=='published'
        sample=json.loads((sample_dir/'blueprint.json').read_text())
        return out({**{k:state[k] for k in ['answers','status','revision']},'report':sample['report'] if published else '', 'proposal':'','decision_packet_available':published,'can_upgrade':False,'service_email_opt_out':False,'booking_url':'https://cal.com/fixture/strategy' if published else None,'cal_enabled':published})
    if path == '/api/funnel/assessment/export':
        assert state['status']=='published' and query['client']==[CLIENT]
        fmt=query['format'][0]
        files={'pdf':('blueprint.pdf','application/pdf'),'xlsx':('blueprint.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),'json':('blueprint.json','application/json'),'decision-zip':('decision-packet.zip','application/zip'),'leadership-pptx':('leadership-brief.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation')}
        assert fmt in files
        name,mime=files[fmt]
        return route.fulfill(status=200,content_type=mime,body=(sample_dir/name).read_bytes())
    if path == '/api/funnel/signwell':
        # Real shape (server/signwell.mjs customerSigning): the paid tenant's signature records; none in this fixture.
        assert req.method == 'GET' and query == {'client':[CLIENT]}
        assert req.headers.get('authorization')=='Bearer '+TOKEN and state['claimed'], path
        return out({'documents':[]})
    if path == '/api/funnel/assessment/cal-status':
        return out({'bookings':[{'state':'confirmed','starts_at':'2099-01-01T12:00:00Z','ends_at':'2099-01-01T12:45:00Z'}] if state['booking'] else []})
    if path == '/api/funnel/assessment/cal-confirm':
        assert data=={'client_id':CLIENT,'booking_uid':'synthetic-cal-reference'}
        state['booking']=True
        return out({'ok':True})
    if path == '/api/portal/requests':
        assert data['client_id']==CLIENT
        state['requests'].append({'subject':data['subject'],'message':data['message'],'status':'open'})
        return out({'ok':True},201)
    unexpected.append(path)
    return out({'error':'Unexpected synthetic endpoint'},500)

try:
    with tempfile.TemporaryDirectory(prefix='wkys-browser-') as tmp:
        subprocess.run(['node','scripts/blueprint-sample-acceptance.mjs',tmp],cwd=REPO,check=True,stdout=subprocess.DEVNULL)
        sample_dir=Path(tmp)/'manufacturing'
        with sync_playwright() as pw:
            executable=Path(os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
            browser=pw.chromium.launch(executable_path=str(executable) if executable.is_file() else None,headless=True,args=['--no-sandbox'])
            context=browser.new_context(viewport={'width':390,'height':844},service_workers='block',accept_downloads=True)
            page=context.new_page();page.set_default_timeout(8000)
            page.on('pageerror',lambda err:errors.append(str(err)))
            def handle(route):
                try:
                    url=route.request.url
                    if url==STRIPE:
                        state['stripe_seen']+=1
                        # Synthetic Stripe sends the buyer back to the return page. A document redirect (not a 302) keeps the
                        # follow-up request inside these routes in --intercept mode, where the origin has no DNS.
                        return route.fulfill(status=200,content_type='text/html',body=f'<!doctype html><meta http-equiv="refresh" content="0;url={origin}/assessment-return">')
                    if not url.startswith(origin+'/'):
                        return route.abort()
                    path=urlsplit(url).path
                    if path.startswith('/api/'):
                        return api(route,sample_dir)
                    if not args.intercept:
                        return route.continue_()
                    file=(ROOT/unquote(path).lstrip('/')).resolve()
                    if not file.is_relative_to(ROOT):return route.abort()
                    if file.is_dir():file=file/'index.html'
                    elif not file.exists() and not file.suffix:file=file.with_suffix('.html')
                    if not file.is_file():return route.fulfill(status=404,body='Not found')
                    return route.fulfill(status=200,content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream',body=file.read_bytes())
                except Exception as exc:
                    assertion_errors.append(f'{route.request.url}: {exc!r}')
                    return route.fulfill(status=500,body='Fixture assertion failed')
            context.route('**/*',handle)
            def wait_until(check,what,ms=8000):
                for _ in range(ms//100):
                    if check():return
                    page.wait_for_timeout(100)
                raise AssertionError('timed out: '+what)
            def open_email_link():
                # The emailed sign-in link is a fresh document load; a hash-only change on /client would not re-run sign-in.
                page.goto('about:blank');page.goto(origin+'/client#access_token='+TOKEN+'&expires_in=3600')
            # Disabled offer is not purchasable, even with a public return link.
            offer=origin+'/ai-opportunity-assessment?utm_source=fixture'
            page.goto(offer,timeout=15000)
            form=page.locator('#direct-purchase');button=form.locator('button')
            # Closed checkout says so (any wording) and the button stays disabled.
            expect(page.locator('#purchase-status')).not_to_be_empty()
            expect(button).to_be_disabled()
            state['terms_enabled']=True;page.reload();expect(button).to_be_enabled()
            expect(page.locator('#purchase-terms')).to_contain_text('Synthetic nonbinding')
            form.locator('[name=name]').fill('Synthetic buyer');form.locator('[name=email]').fill(EMAIL)
            form.locator('[name=company]').fill('Synthetic manufacturer')
            button.click();assert not state['direct'],'Terms must be accepted before purchase'
            form.locator('[name=terms]').check();button.click()
            expect(page.locator('#purchase-status')).to_have_text('Invalid checkout URL')
            assert len(state['direct'])==1 and state['stripe_seen']==0
            state['checkout_url']=STRIPE;button.click();page.wait_for_url(origin+'/assessment-return')
            assert state['stripe_seen']==1 and len(state['direct'])==2
            assert state['direct'][0]['id']==state['direct'][1]['id'],'Retry must retain idempotency ID'
            assert state['direct'][0]['checkout_recovery_token']==state['direct'][1]['checkout_recovery_token']
            # The return page explains what happens next (any wording); payment is confirmed only by the signed event.
            expect(page.locator('h1')).to_be_visible();expect(page.locator('[data-blueprint-promise]')).to_be_visible()
            # Merely returning from Stripe cannot activate the fixture workspace.
            page.locator('a[href="/client"]').first.click()
            page.locator('[name=email]').fill(EMAIL);page.evaluate("document.querySelectorAll('details.password-login').forEach(d=>d.open=true)");page.locator('[name=password]').fill('synthetic-only')
            page.locator('#login-form button[type=submit]').click()
            expect(page.locator('#notice')).to_contain_text('No paid workspace is assigned yet')
            expect(page.locator('#assessment-panel')).to_be_hidden()
            page.locator('#logout').click();expect(page.locator('#login')).to_be_visible()
            # This flag models a separate verified payment event, not a browser action or Stripe proof.
            state['paid']=True
            open_email_link()
            panel=page.locator('#assessment-panel');expect(panel).to_be_visible()
            assert 'access_token' not in page.url
            panel.get_by_role('combobox',name=re.compile(r'^\s*Automation scope')).select_option('personal')
            panel.get_by_role('combobox',name=re.compile(r'^\s*Your role')).select_option('individual')
            # Personal scope offers personal-time estimates and never the business hourly-value field.
            expect(panel.locator('#assessment-personal_total_hours_week')).to_have_count(1)
            assert panel.locator('#assessment-finance_hourly_value_usd').count()==0
            page.once('dialog',lambda dialog:dialog.accept())
            panel.get_by_role('combobox',name=re.compile(r'^\s*Automation scope')).select_option('multi_venture')
            panel.get_by_role('combobox',name=re.compile(r'^\s*Your role')).select_option('multi_venture')
            panel.locator('fieldset input[type=checkbox]').first.check()
            # The intake is a five-step form: answer every question on each step, then move on.
            next_step=panel.get_by_role('button',name=re.compile(r'next',re.I))
            for step in range(5):
                for field in panel.locator('textarea:visible').all():field.fill('Synthetic workflow and requirements, with no confidential content.')
                if step<4:next_step.click()
            submit=panel.get_by_role('button',name=re.compile(r'^\s*submit',re.I))
            consent=panel.get_by_role('checkbox',name=re.compile(r'consent',re.I))
            expect(consent).not_to_be_checked()
            submit.click()
            # Without AI-processing consent the submit is refused in the browser: nothing is sent and the status stays intake.
            expect(consent).to_be_focused()
            assert state['submit_posts']==0 and state['status']=='intake'
            before=state['revision']
            panel.get_by_role('button',name=re.compile(r'^\s*save',re.I)).click()
            wait_until(lambda:state['revision']>before,'save and resume later stores a new revision')
            assert state['status']=='intake' and state['answers']['automation_scope']=='multi_venture'
            expect(page.locator('[data-tab=systems]')).to_be_hidden()
            consent.check()
            submit.click()
            wait_until(lambda:state['status']=='submitted','submit with consent reaches the server')
            # Once submitted, the intake form is gone and no Blueprint files are offered before publication.
            expect(submit).to_have_count(0)
            assert state['submit_posts']==1 and state['answers']['automation_scope']=='multi_venture'
            expect(panel.get_by_role('button',name=re.compile(r'PDF'))).to_have_count(0)
            expect(panel.get_by_role('button',name=re.compile(r'decision packet',re.I))).to_have_count(0)
            # Publication is an external worker fixture transition; never generate a fake PASS here.
            state['status']='published';state['revision']+=1
            open_email_link()
            expect(panel.locator('.bp-delivery-bar').first).to_be_visible()
            expect(page.locator('[data-tab=systems]')).to_be_hidden()
            page.evaluate("document.querySelectorAll('#assessment-panel details').forEach(d=>d.open=true)")
            # Each export button downloads exactly the bytes the server sent for its format.
            for suffix,name,filename in [('pdf',r'PDF','blueprint.pdf'),('xlsx',r'xlsx|excel|workbook','blueprint.xlsx'),('json',r'json','blueprint.json'),('zip',r'zip|decision packet','decision-packet.zip'),('pptx',r'pptx|presentation','leadership-brief.pptx')]:
                with page.expect_download() as info:panel.get_by_role('button',name=re.compile(name,re.I)).first.click()
                download=info.value;assert download.suggested_filename.endswith('.'+suffix),download.suggested_filename
                assert Path(download.path()).read_bytes()==(sample_dir/filename).read_bytes(),filename
            booking=panel.locator('a[href="https://cal.com/fixture/strategy"]')
            reference=panel.get_by_role('textbox',name=re.compile(r'booking reference',re.I))
            expect(booking).to_be_visible();expect(reference).to_be_visible()
            reference.fill('synthetic-cal-reference')
            panel.get_by_role('button',name=re.compile(r'^\s*confirm',re.I)).click()
            wait_until(lambda:state['booking'],'booking reference reaches the server')
            # With a confirmed booking on record, the booking link and reference box are hidden (not merely collapsed).
            expect(panel.locator('a[href="https://cal.com/fixture/strategy"]')).to_have_js_property('hidden',True)
            expect(panel.get_by_role('textbox',name=re.compile(r'booking reference',re.I),include_hidden=True)).to_have_js_property('hidden',True)
            page.locator('#logout').click();expect(panel).to_be_hidden()
            assert page.evaluate('localStorage.length===0 && !Object.values(sessionStorage).some(v=>v.includes("synthetic.browser.token"))')
            # Preserve optional presales as a separate journey, not a checkout dependency.
            state['terms_enabled']=False
            page.goto(origin+'/assessment-start');profile=page.locator('#readiness')
            profile.locator('[name=name]').fill('Synthetic user');profile.locator('[name=email]').fill(EMAIL)
            profile.locator('[name=goals]').first.check();profile.locator('[name=consent]').check()
            profile.locator('button[type=submit]').click()
            expect(page.locator('#readiness-result')).to_be_visible();expect(page.locator('#checkout')).to_be_disabled()
            assert state['profile']['goals']==['Automate business workflows']
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'mobile readiness overflow'
            page.goto(origin+'/marketing-preferences?confirm='+'a'*64)
            page.locator('#preference').click();expect(page.locator('#result')).to_have_text('Subscription confirmed.')
            assert 'confirm=' not in page.url
            assert not unexpected,unexpected;assert not assertion_errors,assertion_errors;assert not errors,errors
            browser.close()
            print('Chromium synthetic UI acceptance passed: direct purchase gating, invalid redirect, idempotent retry, unpaid return, verified-payment fixture claim, intake, exports, consultation, logout and optional readiness. No real provider or database acceptance.')
finally:
    if server:server.shutdown();server.server_close()
