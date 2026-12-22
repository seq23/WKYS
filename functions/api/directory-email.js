import {directoryEmail} from '../../server/directory-email.mjs';
export const onRequest=({request,env,waitUntil})=>directoryEmail(request,env,undefined,waitUntil);
