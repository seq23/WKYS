// directory.wekeepyouspry.com -> https://wekeepyouspry.com/directory (her yes 18 Dec 2026: the directory lives on the
// main site and the subdomain points at it). _routes.json sends only "/" and /api/* here, so this runs on the
// homepage path and the API; every other host passes straight through.
export const DIRECTORY_HOST = 'directory.wekeepyouspry.com';
export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === DIRECTORY_HOST) return Response.redirect('https://wekeepyouspry.com/directory' + url.search, 301);
  return next();
}
