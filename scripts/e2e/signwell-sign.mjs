// Signs one SignWell embedded signing page as the test signer, whatever step the page is on (test-mode notice,
// first field, typed-signature dialog, Agree & Finish). Used only by the local acceptance run on a test_mode document.
export async function signEmbedded(page,url,{log=()=>{}}={}){
 if(!/^https:\/\/www\.signwell\.com\/docs\/[A-Za-z0-9/_-]+\/?$/.test(url))throw Error('SIGNWELL_URL_UNSAFE');
 // SignWell's page keeps live connections open, so "network idle" may never come (p5 on ddf341c timed out here after
 // 30 s while three other runs signed): wait for the document itself, then the loop below waits for each step.
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 const vis=l=>l.first().isVisible().catch(()=>false);
 // A click the page swallows (a modal that appears mid-step) is logged and retried on the next pass, never a 30 s hang.
 const press=async(l,name)=>{try{await l.first().click({timeout:5000});log(name);}catch{log(name+' blocked');}};
 for(let i=0;i<15;i++){
  await page.waitForTimeout(1500);
  const text=(await page.locator('body').innerText()).replace(/\s+/g,' ');
  if(/Document complete!/i.test(text)){log('complete');return 'complete';}
  // The test-mode notice is a blocking modal: it must go first or it swallows every other click.
  const cont=page.getByRole('button',{name:'Continue'});if(await vis(cont)){await press(cont,'continue');continue;}
  const agree=page.locator('a:visible, button:visible',{hasText:'AGREE & FINISH'});if(await vis(agree)){await press(agree,'agree');continue;}
  const save=page.locator('a:visible',{hasText:/^Save$/});if(await vis(save)){await press(save,'save');continue;}
  const field=page.getByText('Click or Enter to SIGN');if(await vis(field)){await press(field,'field');continue;}
  const start=page.locator('a:visible',{hasText:/click to start|next field/i});if(await vis(start)){await press(start,'start');continue;}
  log('waiting');
 }
 throw Error('SIGNWELL_SIGN_STUCK');
}
