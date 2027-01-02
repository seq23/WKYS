// Serves the built public/ folder so a pull request's journey can walk pages that are not live yet
// (.github/workflows/journeys.yml, site "wkys-pr"). Clean URLs and the /* headers as on Pages. No
// database, no secrets: the two reads the checkout page makes on load answer with TEST stand-ins and
// every other API call is refused, so nothing can be written or paid from here.
import {createServer} from 'node:http';
import {readFileSync,statSync} from 'node:fs';
import {join,normalize,extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.xml':'application/xml','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.pdf':'application/pdf','.woff2':'font/woff2'};
const stubs={
  '/api/funnel/terms':{required:true,checkout_enabled:true,terms:{id:'00000000-0000-0000-0000-000000000000',version:0,body:'TEST agreement text (pull request walk)'}},
  '/api/scheduling':{},
  // The free tool pages ask these two on load; both answer what the live site answers.
  '/api/funnel/sample-followup/availability':{enabled:true},
  '/api/funnel/diagnostic-reuse-availability':{enabled:true,revocation_enabled:true}
};
const headers={};
for(const line of readFileSync(join(root,'_headers'),'utf8').split(/\n\s*\n|\n(?=\S)/)[0].split('\n').slice(1)){
  const at=line.indexOf(':');if(at>0)headers[line.slice(0,at).trim()]=line.slice(at+1).trim();
}
const file=path=>{try{return statSync(path).isFile()?path:null;}catch{return null;}};

createServer((req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const send=(status,type,body)=>{res.writeHead(status,{...headers,'Content-Type':type});res.end(req.method==='HEAD'?undefined:body);};
  if(path.startsWith('/api/')){
    if(req.method!=='GET'||!stubs[path])return send(405,'application/json','{"error":"not served on a pull request walk"}');
    return send(200,'application/json',JSON.stringify(stubs[path]));
  }
  const base=join(root,normalize(path));
  if(!base.startsWith(root.replace(/\/$/,'')))return send(404,'text/plain','not found');
  const found=file(base)||file(base.replace(/\/$/,'')+'.html')||file(join(base,'index.html'));
  if(!found)return send(404,'text/html; charset=utf-8',readFileSync(join(root,'404.html')));
  send(200,types[extname(found)]||'application/octet-stream',readFileSync(found));
}).listen(Number(process.env.PORT)||8788,()=>console.log('journey server up'));
