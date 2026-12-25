import {directorySuggest} from '../../server/directory-suggest.mjs';
export const onRequest=({request,env})=>directorySuggest(request,env);
