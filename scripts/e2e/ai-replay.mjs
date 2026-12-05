// $0 replay of a saved paid run: answers Claude and Gemini requests from a fixture folder, with no network at all.
// Used to reach a late stage (owner QA, release, the $8,500 upgrade) without paying again, and by CI so that stage
// is guarded on every push. The folder holds the visible answers a real run saved (claude-blueprint.txt from run 35,
// gemini-pass.json the reviewer's verdict; each Implementation options approach was given its closing
// 'RECOMMENDED: CONFIGURE' label by hand when that label became required, matching run 35's own Technology alternatives); usage numbers are run 35's real ones, so the database budget is exercised.
// Anything that is not a Claude or Gemini request is refused: a replay can never reach a real provider.
import {readFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
const ANTHROPIC='https://api.anthropic.com',GEMINI='https://generativelanguage.googleapis.com';
export function replayFetcher(dir){
 if(typeof dir!=='string'||!isAbsolute(dir))throw Error('AI_REPLAY_DIR_INVALID: an absolute fixture folder is required');
 const claude=readFileSync(join(dir,'claude-blueprint.txt'),'utf8'),gemini=readFileSync(join(dir,'gemini-pass.json'),'utf8');
 JSON.parse(claude);JSON.parse(gemini);
 const calls={anthropic:0,gemini:0};
 const reply=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
 const sse=events=>new Response(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{status:200,headers:{'Content-Type':'text/event-stream'}});
 async function fetcher(input,options={}){
  const origin=new URL(typeof input==='string'||input instanceof URL?input:input.url).origin;
  // A streamed request (production streams the writer) gets Claude's event stream, so CI reads the same shape a paid run does.
  if(origin===ANTHROPIC){calls.anthropic++;let stream=false;try{stream=JSON.parse(options?.body).stream===true;}catch{}
   if(stream)return sse([{type:'message_start',message:{type:'message',role:'assistant',content:[],usage:{input_tokens:3431,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'text',text:''}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text:claude}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:9226}},{type:'message_stop'}]);
   return reply({type:'message',role:'assistant',stop_reason:'end_turn',content:[{type:'text',text:claude}],usage:{input_tokens:3431,output_tokens:9226}});}
  if(origin===GEMINI){calls.gemini++;return reply({candidates:[{content:{role:'model',parts:[{text:gemini}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:12713,candidatesTokenCount:26,thoughtsTokenCount:1028}});}
  throw Error('AI_REPLAY_REFUSED: '+origin+' is not a replayed model provider');
 }
 fetcher.calls=calls;
 return fetcher;
}
