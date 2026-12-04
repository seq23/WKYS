import {calEvent,calLink} from '../../server/cal-booking.mjs';
import {isLocalAcceptance,acceptanceEmail} from '../../server/checkout-mode.mjs';
import {db,rpc,reply,HttpError} from '../../server/funnel.mjs';
export async function onRequest({request,env}){
 if(isLocalAcceptance(env)&&(!env.WKYS_ACCEPTANCE_DELIVERY||new URL(request.url).origin!==env.WKYS_ACCEPTANCE_ORIGIN))return reply({error:'Scheduling unavailable'},404);
 if(env.SPRY_CAL_ENABLED!=='true')return reply({error:'Scheduling unavailable'},404);
 if(request.method==='GET')return reply({presales_url:calLink(env.SPRY_CAL_PRESALES_URL)});
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 try{const event=await calEvent(request,env);if(event&&isLocalAcceptance(env)&&(!acceptanceEmail(env,event.p_email)||event.p_kind!=='strategy'))return reply({error:'Isolated booking scope mismatch'},403);if(event)await rpc(db(env),'spry_record_cal_booking',event);return reply({ok:true});}
 catch(e){return reply({error:'Booking event not accepted'},e instanceof HttpError?e.status:503);}
}
