// Read-only static local preview. Never proxies /api, purchases or credentials.
// Run: npm run build && node scripts/preview-local.mjs
import {createServer} from 'node:http';
import {readFile,stat,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','public');
const port=Number(process.env.WKYS_PREVIEW_PORT||8788);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Preview port must be 1024–65535');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.pdf':'application/pdf'};
const send=(res,code,text,type='text/plain; charset=utf-8')=>{res.writeHead(code,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(text);};
createServer(async(req,res)=>{
 if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'Local preview is read-only');
 let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{return send(res,400,'Bad URL');}
 if(pathname.startsWith('/api/'))return send(res,503,'{"error":"Local static preview: backend/provider actions disabled"}','application/json');
 if(pathname.includes('\\')||pathname.includes('\0')||pathname.split('/').includes('..'))return send(res,400,'Invalid path');
 let target=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!target.startsWith(root+path.sep)&&target!==root)return send(res,403,'Forbidden');
 try{let info=await stat(target);if(info.isDirectory())target=path.join(target,'index.html');}
 catch{if(!path.extname(target))target+='.html';}
 try{const real=await realpath(target);if(!real.startsWith(root+path.sep))return send(res,403,'Forbidden');const bytes=await readFile(real);res.writeHead(200,{'Content-Type':mime[path.extname(real)]||'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'});res.end(req.method==='HEAD'?undefined:bytes);}catch{return send(res,404,'Page not found');}
}).listen(port,'127.0.0.1',()=>console.log(`WKYS read-only preview: http://127.0.0.1:${port}/  (Discover: /discover · Free tools: /free-ai-tools)`));
