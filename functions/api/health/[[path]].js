// GET /api/health/real-sale and GET /api/health/writer: read-only proofs (server/health.mjs). No customer data.
import {healthRoute} from '../../../server/health.mjs';
export async function onRequest({request,env,params}){
 const name=Array.isArray(params.path)?params.path.join('/'):String(params.path||'');
 return healthRoute(request,env,name);
}
