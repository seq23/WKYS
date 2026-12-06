import {handleCoachHttpRequest} from '../../../../server/intake-coach.mjs';

export async function onRequest(context){
 return handleCoachHttpRequest({request:context.request,env:context.env});
}
