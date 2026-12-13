// The private Blueprint renderer (frozen design v7 PD86). Reached only through the Pages service binding (no public URL:
// workers_dev and preview_urls are off). It takes one volume's HTML from server/blueprint-html.mjs and the bookmark count
// that HTML must produce, prints it with headless Chromium on Browser Rendering (tagged, with the outline), checks the
// PDF (server/pdf-check.mjs) and returns it. A PDF with any finding is refused with the findings, never returned; a
// browser that fails to start is a 503, never an empty file. Nothing is stored or logged: the HTML is a buyer's plan.
import puppeteer from '@cloudflare/puppeteer';
import {FONT_FILES} from '../server/blueprint-html.mjs';
import {renderRequest} from './render-request.mjs';
import interRegular from './fonts/Inter-Regular.ttf';
import interSemiBold from './fonts/Inter-SemiBold.ttf';
import interItalic from './fonts/Inter-Italic.ttf';
import serifRegular from './fonts/InstrumentSerif-Regular.ttf';
import serifItalic from './fonts/InstrumentSerif-Italic.ttf';

const BYTES={inter:interRegular,interSemiBold,interItalic,serif:serifRegular,serifItalic};
const b64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode(...u.subarray(i,i+0x8000));return btoa(s);};
let fonts=null;
const loadFonts=()=>fonts??=Object.fromEntries(Object.keys(FONT_FILES).map(k=>[k,b64(BYTES[k])]));
export default {fetch:(request,env)=>renderRequest(request,env,{launch:b=>puppeteer.launch(b),fonts:loadFonts})};
