// The renderer's request handling, apart from the font and browser imports so Node tests drive the real code path
// (render/worker.mjs wires in Browser Rendering and the embedded font files).
import {withFonts} from '../server/blueprint-html.mjs';
import {PDF_OPTIONS,pdfFindings} from '../server/pdf-check.mjs';
const MAX_HTML=4_000_000;
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function renderRequest(request,env,{launch,fonts}){
 if(request.method!=='POST')return json(405,{error:'POST only'});
 let body;try{body=await request.json();}catch{return json(400,{error:'body must be JSON'});}
 const {html,bookmarks}=body||{};
 if(typeof html!=='string'||!html.startsWith('<!DOCTYPE html>')||html.length>MAX_HTML||!html.includes('/*@font-faces*/'))return json(400,{error:'html must be one Blueprint volume from the template'});
 if(!Number.isInteger(bookmarks)||bookmarks<1||bookmarks>2000)return json(400,{error:'bookmarks must be the volume outline length'});
 if(!env?.BROWSER)return json(503,{error:'RENDER_UNAVAILABLE no browser binding'});
 let browser;
 try{
  browser=await launch(env.BROWSER);
  const page=await browser.newPage();
  // The volume is self-contained (fonts inlined as data: URLs): no script runs and nothing is fetched from the network,
  // so text that ever slipped past escaping could neither run nor call out.
  await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);
  page.on('request',r=>{const u=r.url();return /^(data:|about:blank)/.test(u)?r.continue():r.abort();});
  await page.setContent(withFonts(html,fonts()),{waitUntil:'load',timeout:60000});
  await page.evaluate(()=>document.fonts.ready);
  const pdf=new Uint8Array(await page.pdf({...PDF_OPTIONS}));
  const findings=await pdfFindings(pdf,{bookmarks});
  if(findings.length)return json(422,{error:'RENDER_REFUSED',findings});
  return new Response(pdf,{headers:{'Content-Type':'application/pdf','Cache-Control':'no-store'}});
 }catch(e){const why='RENDER_UNAVAILABLE '+String(e?.message||e).slice(0,160);console.error(why);return json(503,{error:why});}
 finally{if(browser)await browser.close().catch(()=>{});}
}
