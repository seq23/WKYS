// The buyer's real private workspace (/client), as a person sees it, on the local acceptance stack:
// 390 px (phone) and 1280 px (laptop), light and dark. Each screen must show the expected text,
// never scroll sideways, and is saved as a full-page PNG beside the receipt (outside the repo).
// Imported dynamically by the acceptance runner so the plain test job never needs Playwright.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

export const WIDTHS=Object.freeze([390,1280]);
export const SCHEMES=Object.freeze(['light','dark']);

export async function clientScreens({origin,token,dir,label,expectText,expectSelector=null,refuseText=[]}){
 assert.match(label,/^[a-z-]{1,30}$/);assert.ok(typeof expectText==='string'&&expectText.length>2);
 const browser=await chromium.launch();const out=[];
 try{
  for(const width of WIDTHS)for(const colorScheme of SCHEMES){
   const context=await browser.newContext({viewport:{width,height:width<600?844:800},colorScheme,serviceWorkers:'block'});
   try{
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e?.name||'Error')));
    await page.goto(origin+'/client#access_token='+token+'&expires_in=3600',{waitUntil:'load',timeout:30000});
    await page.getByText(expectText,{exact:false}).first().waitFor({state:'visible',timeout:30000});
    assert.equal(page.url().includes('access_token'),false,'token left in the address bar');
    // A laid-out view (e.g. the released Blueprint) must really render, not fall back to its raw text.
    if(expectSelector)assert.ok(await page.locator(expectSelector).count()>0,`${label} ${width}px ${colorScheme}: ${expectSelector} not rendered`);
    const body=await page.locator('#assessment-panel').innerText().catch(()=>'');for(const raw of refuseText)assert.ok(!body.includes(raw),`${label} ${width}px ${colorScheme}: raw text shown: ${raw}`);
    const m=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,inner:window.innerWidth,bg:getComputedStyle(document.body).backgroundColor,fg:getComputedStyle(document.body).color}));
    assert.ok(m.scroll<=m.inner+1,`${label} ${width}px ${colorScheme}: page scrolls sideways (${m.scroll} > ${m.inner})`);
    assert.notEqual(m.bg,m.fg,`${label} ${width}px ${colorScheme}: text colour equals background`);
    assert.deepEqual(errors,[],`${label} ${width}px ${colorScheme}: script error on the page`);
    const file='screen-'+label+'-'+width+'-'+colorScheme+'.png';await page.screenshot({path:resolve(dir,file),fullPage:true});
    out.push({width,colorScheme,file,scrollWidth:m.scroll});
   }finally{await context.close();}
  }
 }finally{await browser.close();}
 return out;
}
