// Local render of the hand-made TEST publication (scripts/render-fixture-data.mjs) with the same template, options and
// checks as the render Worker, using Playwright's Chromium on this Mac. Never run on a GitHub runner and never on a
// client's Blueprint (frozen design PD86: buyer Blueprints render only on Browser Rendering in the engine's account).
//   node scripts/render-fixture.mjs [outDir] [--shots]   writes blueprint.pdf, workbook.pdf (+ page PNGs with --shots)
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {blueprintVolumes,withFonts,FONT_FILES} from '../server/blueprint-html.mjs';
import {PDF_OPTIONS,pdfFindings} from '../server/pdf-check.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
export const fontsFromDisk=()=>Object.fromEntries(Object.entries(FONT_FILES).map(([k,f])=>[k,readFileSync(new URL('../render/fonts/'+f,import.meta.url)).toString('base64')]));
const out=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:new URL('./fixtures/render/',import.meta.url).pathname;
const shots=process.argv.includes('--shots');
mkdirSync(out,{recursive:true});
const {data,answers}=await fixturePublication();
const vols=blueprintVolumes(data,{answers,preparedFor:'Brightline Studio (TEST)'}),fonts=fontsFromDisk();
const browser=await chromium.launch();
try{
 for(const name of ['blueprint','workbook']){
  const page=await browser.newPage();
  await page.setContent(withFonts(vols[name].html,fonts),{waitUntil:'load'});
  await page.evaluate(()=>document.fonts.ready);
  const pdf=await page.pdf(PDF_OPTIONS);
  const findings=await pdfFindings(pdf,{bookmarks:vols[name].outline.length});
  writeFileSync(join(out,name+'.pdf'),pdf);
  console.log(name,pdf.length,'bytes',findings.length?'FINDINGS '+JSON.stringify(findings):'clean');
  if(shots){await page.emulateMedia({media:'print'});await page.screenshot({path:join(out,name+'-first.png'),fullPage:false});}
  await page.close();
 }
}finally{await browser.close();}
