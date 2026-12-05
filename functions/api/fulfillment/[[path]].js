import {fulfillment} from '../../../server/fulfillment.mjs';
export const onRequest=({request,env,params})=>fulfillment(request,env,Array.isArray(params.path)?params.path.join('/'):params.path);
