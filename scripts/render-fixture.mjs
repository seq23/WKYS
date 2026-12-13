// Local render of the hand-made TEST publication (scripts/render-fixture-data.mjs) through the render Worker's own request
// handling (scripts/replay/local-render.mjs: render/render-request.mjs on Playwright's Chromium on this Mac). Never run on
// a GitHub runner and never on a client's Blueprint (frozen design PD86: buyer Blueprints render only on Browser
// Rendering in the engine's account).
//   node scripts/render-fixture.mjs [outDir] [--shots]   writes blueprint.pdf, workbook.pdf (+ page PNGs with --shots)
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {localRender,pageShots} from './replay/local-render.mjs';
const out=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:new URL('./fixtures/render/',import.meta.url).pathname;
mkdirSync(out,{recursive:true});
const {data,answers}=await fixturePublication();
const vols=blueprintVolumes(data,{answers,preparedFor:'Brightline Studio (TEST)'}),render=localRender();
for(const name of ['blueprint','workbook']){
 const res=await render.fetch('https://blueprint-render.internal/pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({html:vols[name].html,bookmarks:vols[name].outline.length})});
 if(!res.ok){console.log(name,'REFUSED',res.status,await res.text());process.exitCode=1;continue;}
 const pdf=Buffer.from(await res.arrayBuffer());writeFileSync(join(out,name+'.pdf'),pdf);
 console.log(name,pdf.length,'bytes clean (render checks passed)');
 if(process.argv.includes('--shots'))console.log(name,'shots:',pageShots(join(out,name+'.pdf'),join(out,name)).length);
}
