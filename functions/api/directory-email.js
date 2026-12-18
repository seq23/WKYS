import {directoryEmail} from '../../server/directory-email.mjs';
export const onRequest=({request,env})=>directoryEmail(request,env);
