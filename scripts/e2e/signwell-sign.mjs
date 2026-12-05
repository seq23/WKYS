// Signs one SignWell embedded signing page as the test signer, whatever step the page is on (test-mode notice,
// first field, typed-signature dialog, Agree & Finish). Used only by the local acceptance run on a test_mode document.
export async function signEmbedded(page,url,{log=()=>{}}={}){
 if(!/^https:\/\/www\.signwell\.com\/docs\/[A-Za-z0-9/_-]+\/?$/.test(url))throw Error('SIGNWELL_URL_UNSAFE');
 await page.goto(url,{waitUntil:'networkidle'});
 const vis=l=>l.first().isVisible().catch(()=>false);
 for(let i=0;i<15;i++){
  await page.waitForTimeout(1500);
  const text=(await page.locator('body').innerText()).replace(/\s+/g,' ');
  if(/Document complete!/i.test(text)){log('complete');return 'complete';}
  // The test-mode notice is a blocking modal: it must go first or it swallows every other click.
  const cont=page.getByRole('button',{name:'Continue'});if(await vis(cont)){await cont.first().click();log('continue');continue;}
  const agree=page.locator('a:visible, button:visible',{hasText:'AGREE & FINISH'});if(await vis(agree)){await agree.first().click();log('agree');continue;}
  const save=page.locator('a:visible',{hasText:/^Save$/});if(await vis(save)){await save.first().click();log('save');continue;}
  const field=page.getByText('Click or Enter to SIGN');if(await vis(field)){await field.first().click();log('field');continue;}
  const start=page.locator('a:visible',{hasText:/click to start|next field/i});if(await vis(start)){await start.first().click();log('start');continue;}
  log('waiting');
 }
 throw Error('SIGNWELL_SIGN_STUCK');
}
