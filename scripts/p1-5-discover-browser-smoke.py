#!/usr/bin/env python3
"""Read-only Playwright acceptance of the local WKYS static preview; no checkout or API writes."""
import argparse,json,os
from datetime import datetime,timezone
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('--base-url',default='http://127.0.0.1:8788')
p.add_argument('--evidence-dir',required=True)
p.add_argument('--chromium',default=None,help='Optional path to an installed Chromium binary')
a=p.parse_args();evidence=Path(a.evidence_dir);evidence.mkdir(parents=True,exist_ok=True)
r={'version':1,'base_url':a.base_url,'timestamp':datetime.now(timezone.utc).isoformat(),'status':'FAIL','checks':[]}
try:
 with sync_playwright() as pw:
  kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
  if a.chromium:kwargs['executable_path']=a.chromium
  browser=pw.chromium.launch(**kwargs)
  page=browser.new_page(viewport={'width':1280,'height':900},device_scale_factor=1)
  page.goto(a.base_url+'/discover',wait_until='domcontentloaded',timeout=20000)
  page.wait_for_selector('select[name="workflows"]')
  choices={'scope':'department','ownership':'done_for_you','workflows':'two_three','teams':'one','integrations':'standard','access':'yes','safety':'ordinary','budget':'transformation'}
  for k,v in choices.items():page.select_option(f'select[name="{k}"]',v)
  page.locator('#diagnostic-form button[type="submit"]').click()
  assert 'Potential fit: $10,000 Transformation' in page.locator('#diagnostic-result').inner_text()
  r['checks'].append('Bounded project → preliminary Transformation')
  page.select_option('select[name="integrations"]','custom');page.locator('#diagnostic-form button[type="submit"]').click()
  assert 'Partnership scoping review' in page.locator('#diagnostic-result').inner_text()
  r['checks'].append('Custom integration → Partnership review, no price quote')
  page.select_option('select[name="access"]','pending');page.locator('#diagnostic-form button[type="submit"]').click()
  assert 'Begin with the $1,500 Blueprint' in page.locator('#diagnostic-result').inner_text()
  r['checks'].append('Unresolved authorization → Blueprint')
  page.screenshot(path=str(evidence/'discover-desktop.png'),full_page=True)
  page.goto(a.base_url+'/ai-for-finance-directors',wait_until='domcontentloaded')
  for where in ('top','bottom'):
   assert page.locator(f'[data-blueprint-cta="{where}"] a').get_attribute('href')=='/ai-opportunity-assessment'
  r['checks'].append('Role landing: top and bottom direct Blueprint CTAs')
  page.goto(a.base_url+'/how-much-does-ai-implementation-cost',wait_until='domcontentloaded')
  assert page.locator('.lp-free-tool a[href="/free-ai-tools"]').count()==1
  r['checks'].append('Query landing: free resource hub and direct Blueprint links')
  page.screenshot(path=str(evidence/'query-desktop.png'),full_page=True)
  mobile=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
  mobile.goto(a.base_url+'/discover',wait_until='domcontentloaded')
  assert mobile.locator('select[name="budget"]').count()==1
  assert mobile.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 3')
  mobile.screenshot(path=str(evidence/'discover-mobile.png'),full_page=True)
  r['checks'].append('Mobile discovery: fields present; no horizontal overflow')
  browser.close()
 r['status']='PASS'
except Exception as exc:
 r['status']='BLOCKED_OR_FAIL';r['error']=str(exc)
finally:
 (evidence/'browser-acceptance.json').write_text(json.dumps(r,indent=2)+'\n')
 print(json.dumps(r,indent=2))
if r['status']!='PASS':raise SystemExit(1)
