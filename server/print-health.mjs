// Live PDF print check (founder walk 13): a frozen options object broke every print from 12 to 20 Dec and nothing noticed
// for 8 days. This prints a hand-made TEST Blueprint through the same BLUEPRINT_RENDER service binding a buyer's download
// uses (renderVolume: the template, the embedded fonts, the renderer's own print checks), so a dead printer turns the deploy
// red. No buyer data, no database read, no paid call. A failure is a NAMED stop, never a pass.
import {renderVolume} from './blueprint-render.mjs';
import {fixturePublication} from '../scripts/render-fixture-data.mjs';
export async function printRouteCheck(env,{render=env?.BLUEPRINT_RENDER,now=new Date(),make=fixturePublication}={}){
 const checked_at=now.toISOString();const stop=(name,details={})=>({status:503,body:{ok:false,state:'STOP',stop:name,checked_at,...details}});
 if(!render||typeof render.fetch!=='function')return stop('PRINT_RENDERER_NOT_BOUND');
 let bytes;
 try{
  const {data,answers}=await make();
  bytes=await renderVolume(render,data,'blueprint',{answers,preparedFor:'Print check (TEST)'});
 }catch(e){
  const s=e?.status;
  if(s===500)return stop('PRINT_CHECKS_FAILED');
  if(s===502)return stop('PRINT_NOT_A_PDF');
  if(s===503)return stop('PRINT_RENDERER_DOWN');
  return stop('PRINT_CHECK_UNKNOWN');
 }
 if(!(bytes instanceof Uint8Array)||bytes.length<1000||String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')return stop('PRINT_NOT_A_PDF');
 return {status:200,body:{ok:true,state:'PASS',stop:null,bytes:bytes.length,checked_at}};
}
