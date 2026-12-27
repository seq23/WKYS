// Builds public/, the folder Cloudflare Pages serves (functions/ ships beside it from the repo root).
// Root *.html are the hand-written sources; site/pages/*.mjs are the landing pages; questions/ is
// the search loop's output. Heads, nav, footer, offers, the inquiry form, JSON-LD, sitemap.xml and
// llms.txt are rendered here from site/data.mjs, so every page states the same name and prices.
import { mkdir, cp, rm, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {refundFacts} from '../assets/offer-facts.js';
import {acceptedQuestions} from './p2-publication.mjs';
import { SITE, OFFERS, PAGES, FOOTER_GROUPS } from '../site/data.mjs';
import { head, header, footer, homeOffers, homeCompareTable, inquiry, landing, resourcesLibrary, esc, visibleFaq, jsonld, withBase, abs } from '../site/render.mjs';
import { LANDING } from '../site/pages/index.mjs';
import { industryCards } from '../site/pages/industries.mjs';
import { scopeCards, buyerCards, experienceBuyerCards } from '../site/paths.mjs';
import {sampleCases,sampleHomeSpotlight,sampleIndexBody,sampleDetailBody,samplePdfBody} from '../site/sample-preview.mjs';
import { SCENARIOS, scenarioHubBody, scenarioDetailBody } from '../site/scenarios.mjs';
import { trustBlock, trustFaq } from '../site/trust-blocks.mjs';
import { ENTRIES as DIRECTORY } from '../site/directory-data.mjs';
import { industryBlock, hubBody, entryBody, startBody, startJsonld, START_PATH, entryPath, entryImage, entryTitle, entryDescription, entryJsonld, hubJsonld, fitTitle, fitDescription } from '../site/directory.mjs';
import { flagOn } from '../site/flags.mjs';
import { homeAgencyGrid } from '../site/comparison-grid.mjs';
import { fillLineMarkers } from '../server/line-sets.mjs';

await rm('public', { recursive: true, force: true });
await mkdir('public');

const accepted = await acceptedQuestions();
const foot = footer(LANDING);
const acceptedLibrary = accepted.length ? `<section class="growth-panel" aria-labelledby="acquisition-library-title"><h2 id="acquisition-library-title">Practical AI worksheets</h2><ul>${accepted.map(p=>`<li><a href="/questions/${p.slug}/">${esc(p.title)}</a></li>`).join('')}</ul></section>` : ''; 
const fill = (html, hasForm) => fillLineMarkers(html)
  .replace('<!--@header-->', header({ hasForm }))
  .replace('<!--@footer-->', foot)
  .replace('<!--@offers-->', homeOffers())
  .replace('<!--@market-compare-->', homeCompareTable())
  .replace('<!--@agency-grid-->', homeAgencyGrid())
  .replace('<!--@inquiry-->', inquiry())
  .replace('<!--@scope-cards-->', scopeCards())
  .replace('<!--@buyer-cards-->', buyerCards())
  .replace('<!--@experience-cards-->', experienceBuyerCards())
  .replace('<!--@industry-cards-->', industryCards(LANDING))
  .replace('<!--@scenarios-hub-->', scenarioHubBody())
  .replace('<!--@resources-library-->', resourcesLibrary(LANDING)+acceptedLibrary)
  .replace('<!--@trust:faq-->', trustFaq())
  .replace(/<!--@trust:([a-z]+)-->/g, (_, id) => trustBlock(id))
  .replace(/<!--@refund:(hours|amount|fee)-->/g, (_, id) => id==='hours' ? String(refundFacts.cancelHours) : refundFacts[id])
  .replace(/<!--@price:(assessment|install|engagement)-->/g, (_, id) => OFFERS.find(o => o.id === id).display);

const sitemap = [];
for (const page of PAGES) {
  const src = await readFile(page.file, 'utf8');
  if (!/<head><!--@head--><\/head>/.test(src)) throw Error(`${page.file}: missing <head><!--@head--></head>`);
  const hasForm = src.includes('<!--@inquiry-->');
  let html = fill(src, hasForm);
  if (page.file === 'index.html') html=html.replace('</main>', sampleHomeSpotlight()+'</main>');
  if (page.file === 'blueprint.html') html=html.replace('</main>', sampleHomeSpotlight()+'</main>');
  const leftover = html.replace('<!--@head-->', '').match(/<!--@[a-z0-9_:]+-->/);
  if (leftover) throw Error(`${page.file}: unknown marker ${leftover[0]}`);
  const faq = visibleFaq(html);
  const ld = page.path ? jsonld({ path: page.path, title: page.title, description: page.description, faq, home: page.home, offers: page.offers, updated: page.updated, crumb: page.title.split(' | ')[0], speakable: html.includes('class="answer"') }) : null;
  html = html.replace('<head><!--@head--></head>', `<head>${head({ ...page, jsonld: ld })}</head>`);
  await writeFile(`public/${page.file}`, html);
  if (page.path && !page.noindex) sitemap.push({ loc: abs(page.path), lastmod: page.updated });
}

for (const page of LANDING) {
  const rendered = landing(page, LANDING);
  // The shared trust blocks (site/trust-blocks.mjs) on the pricing block and /ai-assessment, after the
  // pricing cards or at the top of the body.
  const trust = ['setup','needs','company','privacy'].map(trustBlock).join('');
  const body = page.slug === 'pricing' ? rendered.body.replace(/(<section class="pricing-cards"[\s\S]*?<\/section>)/, `$1${trust}`)
    : page.slug === 'ai-assessment' ? rendered.body.replace('<article class="lp-body">', `<article class="lp-body">${trust}`) : rendered.body;
  if ((page.slug === 'pricing' || page.slug === 'ai-assessment') && !body.includes('id="trust-company"')) throw Error(`${page.slug}: trust blocks not placed`);
  const { faq } = rendered;
  const path = '/' + page.slug;
  const ld = jsonld({ path, title: page.title, description: page.description, faq, offers: page.kind === 'offer', article: page.kind !== 'offer', published: page.published, updated: page.updated, crumb: page.h1, crumbName: page.crumb, speakable: true });
  const html = `<!doctype html><html lang="en"><head>${head({ title: page.title, description: page.description, path, clarity: true, jsonld: ld, type: page.kind === 'offer' ? 'website' : 'article' })}</head><body>${header({ hasForm: true })}${flagOn('directoryPublic') ? body.replace(/<\/article>(?![\s\S]*<\/article>)/, industryBlock(page.slug) + '</article>') : body}${foot}</body></html>`;
  await writeFile(`public/${page.slug}.html`, html);
  sitemap.push({ loc: abs(path), lastmod: page.updated });
}

// Public previews are written from the frozen design's section list (site/sample-preview.mjs); no sample
// fixture is read at build time, and no fixture directory is ever copied to public/.
// The page-by-page preview reads only its manifest and pre-rendered images (scripts/sample-blueprint-preview.mjs).
const pdfSample=JSON.parse(await readFile('data/sample-blueprint-manufacturing.json','utf8'));
if(!pdfSample.pages?.length||pdfSample.pages.length+(pdfSample.withheld||[]).length!==pdfSample.page_count)throw Error('sample Blueprint preview manifest is incomplete');
const samplePages=[{path:'/sample-blueprint',body:sampleIndexBody(),title:'Preview a SPRY AI Blueprint | We Keep You Spry',description:'Blurred-detail fictional previews of the $1,500 SPRY AI Blueprint: one-page plan, setup, first 30 days, daily dashboard and AI system kit.'},{path:'/sample-blueprint-manufacturing',body:samplePdfBody(pdfSample),css:'/assets/sample-pdf.css',title:'Fictional Sample Blueprint Preview | We Keep You Spry',description:'A few pages of a fictional sample from an earlier edition of the SPRY AI Blueprint, written for a fictional manufacturer; the rest blurred.'},...sampleCases.map(c=>({path:'/sample-blueprint-'+c.id,body:sampleDetailBody(c),title:`${c.title} · Blueprint Preview | We Keep You Spry`,description:`Blurred-detail fictional section-by-section $1,500 SPRY AI Blueprint preview for ${c.title.toLowerCase()}; no complete public report.`}))];
for(const page of samplePages){
 const metadata={...page,clarity:false,jsonld:jsonld({path:page.path,title:page.title,description:page.description,crumb:'Blueprint preview',speakable:true})};
 await writeFile(`public/${page.path.slice(1)}.html`,`<!doctype html><html lang="en"><head>${head(metadata)}</head><body>${header({hasForm:false})}${page.body}${foot}</body></html>`);
 sitemap.push({loc:abs(page.path),lastmod:'2026-12-01'});
}

// Dedicated illustrative scenario landing pages (/scenarios/<slug>/).
for (const scenario of SCENARIOS) {
  const path = `/scenarios/${scenario.slug}/`;
  const ld = withBase(jsonld({
    path,
    title: scenario.metaTitle,
    description: scenario.metaDescription,
    article: true,
    published: scenario.published,
    updated: scenario.updated,
    crumb: scenario.title,
    parentCrumb: { name: 'Illustrative Scenarios', path: '/scenarios' },
  }), { path, title: scenario.metaTitle, description: scenario.metaDescription });
  const html = `<!doctype html><html lang="en"><head>${head({ title: scenario.metaTitle, description: scenario.metaDescription, path, clarity: false, jsonld: ld, type: 'article' })}</head><body>${header({ hasForm: false })}${scenarioDetailBody(scenario, SCENARIOS)}${foot}</body></html>`;
  await mkdir(`public/scenarios/${scenario.slug}`, { recursive: true });
  await writeFile(`public/scenarios/${scenario.slug}/index.html`, html);
  sitemap.push({ loc: abs(path), lastmod: scenario.updated });
}

// The AI workflow directory (/directory, /directory/<slug>/). While directoryPublic is off it is a preview:
// built, noindex, and kept out of sitemap.xml and llms.txt.
{ const pub = flagOn('directoryPublic'), css = '/assets/directory.css';
  const page = (meta, body) => `<!doctype html><html lang="en"><head>${head({ ...meta, jsonld: withBase(meta.jsonld, meta), clarity: false, css, noindex: !pub })}</head><body class="dir-dark">${header({ hasForm: false })}${body}${foot}<script src="/assets/directory.js" defer></script></body></html>`;
  await writeFile('public/directory.html', page({ title: fitTitle('Free AI Workflow Directory for Business Owners'), description: fitDescription('Free one-page guides to everyday AI for business owners who are not technical: the steps, the tools and what to watch out for.'), path: '/directory', image: '/assets/directory/directory.png', imageAlt: 'Free AI workflow directory by We Keep You Spry', jsonld: hubJsonld(abs) }, hubBody()));
  if (pub) sitemap.push({ loc: abs('/directory'), lastmod: '2026-12-18' });
  await mkdir('public/directory/start-here', { recursive: true });
  await writeFile('public/directory/start-here/index.html', page({ title: fitTitle("Where to Start With AI When You're Not Technical"), description: fitDescription('Five plain steps for business owners who have never set up an AI tool, three easy first jobs, and answers to the questions first-timers ask.'), path: START_PATH, type: 'article', image: '/assets/directory/directory.png', imageAlt: 'Where to start with AI: free guide by We Keep You Spry', jsonld: startJsonld(abs) }, startBody()));
  if (pub) sitemap.push({ loc: abs(START_PATH), lastmod: '2026-12-18' });
  for (const e of DIRECTORY) {
    if (!existsSync(entryImage(e).slice(1))) throw Error(`directory: missing share image ${entryImage(e)} (run node scripts/directory-images.mjs)`);
    await mkdir(`public/directory/${e.slug}`, { recursive: true });
    await writeFile(`public/directory/${e.slug}/index.html`, page({ title: entryTitle(e), description: entryDescription(e), path: entryPath(e), type: 'article', image: entryImage(e), imageAlt: e.title, jsonld: entryJsonld(e, abs) }, entryBody(e)));
    if (pub) sitemap.push({ loc: abs(entryPath(e)), lastmod: '2026-12-18' });
  } }

// Copied as they are. client.html and founder.html are the signed-in apps: never re-rendered.
// assessment-start.html is copied with only its trust markers filled (the checkout acceptance block, what you'll need).
{ const src = await readFile('assessment-start.html', 'utf8'), out = src.replace(/<!--@trust:([a-z]+)-->/g, (_, id) => trustBlock(id));
  if (/<!--@[a-z:]+-->/.test(out) || !out.includes('id="checkout-acceptance"')) throw Error('assessment-start.html: checkout block not placed');
  await writeFile('public/assessment-start.html', out); }
const indexNowKey = (await readdir('.')).filter(f => /^[a-f0-9]{32}\.txt$/.test(f));
if (indexNowKey.length !== 1) throw Error(`expected one IndexNow key file at the root, found ${indexNowKey.length}`);
for (const file of ['client.html', 'founder.html', 'fulfillment.html', 'assessment-return.html', 'marketing-preferences.html', 'robots.txt', 'BingSiteAuth.xml', '_headers', '_redirects', '_routes.json', 'assets', ...indexNowKey]) await cp(file, `public/${file}`, { recursive: true });
// Pinned lines in browser assets: the build writes each marked line's words (server/line-sets.mjs) into the served copy.
{ const walk = async d => (await Promise.all((await readdir(d, { withFileTypes: true })).map(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]))).flat();
  for (const f of (await walk('public/assets')).filter(f => f.endsWith('.js'))) {
    const src = await readFile(f, 'utf8'); if (!src.includes('<!--@line:')) continue;
    const out = fillLineMarkers(src, 'js'); if (out.includes('<!--@line:')) throw Error(`${f}: a line marker is not a whole string literal`);
    await writeFile(f, out); } }
for (const icon of ['favicon.ico', 'apple-touch-icon.png']) await cp(`assets/${icon}`, `public/${icon}`);
await writeFile('public/site.webmanifest', JSON.stringify({
  name: SITE.name,
  short_name: SITE.short,
  start_url: '/',
  icons: [{ src: '/assets/mark.svg', sizes: 'any', type: 'image/svg+xml' }],
}));

// Search loop question pages (questions/<slug>/index.html), when the engine has written any.
for (const page of accepted) {
  await mkdir(`public/questions/${page.slug}`,{recursive:true});
  await writeFile(`public/questions/${page.slug}/index.html`,page.html);
  if (!/<meta name="robots" content="[^"]*noindex/.test(page.html)) sitemap.push({loc:`${SITE.url}/questions/${page.slug}/`,lastmod:page.modified});
}

await writeFile('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map(u => `<url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);

const group = kind => LANDING.filter(p => p.kind === kind).map(p => `- [${p.h1}](${abs('/' + p.slug)}): ${p.description}`).join('\n');
await writeFile('public/llms.txt', `# ${SITE.name}

> ${SITE.name} (${SITE.short}) leads with build-and-handover value and features the standalone $1,500 AI Blueprint as its hero offer: a professional implementation plan for self-service use. Customers can inquire directly about an eligible $10,000 Transformation, which builds, tests, trains and hands over the agreed system, targeting 30 days with signed dependencies. Partnership starts at $25,000 and is custom-scoped. Neither build path requires buying a Blueprint first. ${OFFERS.map(o => `${o.name} ${o.display}`).join('; ')}. Transformation requires separate eligibility and a written scope; Partnership is custom-scoped from $25,000. Eligible verified Blueprint payments may be credited toward Transformation only under the agreement. No live systems audit, automatically generated custom quote, app build under a Blueprint, or outcome guarantee.

Contact: send an inquiry with the form at ${SITE.url}/#inquire (email ${SITE.email}).

## Offers
${OFFERS.map(o => `- [${o.name}: ${o.display}](${abs(o.page)}): ${o.note} ${o.summary}`).join('\n')}
- [Pricing](${abs('/pricing')}): all three prices on one page, with what each includes.

## Use cases
${group('niche')}

## Locations
${group('location')}
${flagOn('directoryPublic') ? `\n## Free AI workflow directory\n- [Free AI workflow directory](${abs('/directory')}): free plain-English one-pagers by industry for owners who are not technical: steps, tools, sources and what to watch out for.\n- [Where to start with AI when you're not technical](${abs(START_PATH)}): five plain steps, three easy first jobs and first-timer questions.\n${DIRECTORY.map(e => `- [${e.title}](${abs(entryPath(e))}): ${e.summary}`).join('\n')}\n` : ''}
## Questions
${group('question')}

## Practical AI worksheets
${accepted.map(p=>`- [${p.title}](${abs('/questions/'+p.slug+'/')}): ${p.description}`).join('\n')}

## Comparisons
${group('comparison')}

## Illustrative scenarios
${SCENARIOS.map(s => `- [${s.title} (${s.role})](${abs('/scenarios/' + s.slug + '/')}): ${s.metaDescription}`).join('\n')}

## Site
- [Home](${SITE.url}/)
- [Choose a scope or responsibility](${abs('/solutions')})
- [Free AI Discovery Center](${abs('/free-ai-tools')})
- [All articles and landing pages](${abs('/resources')})
- [Our approach](${abs('/approach')})
- [Who we help](${abs('/experiences')})
- [AI plan and slides for department heads](${abs('/for-department-heads')})
- [Industries we serve](${abs('/industries')})
- [FAQ](${abs('/faq')})
- [Discover your starting point](${abs('/discover')})
- [Preview every section of a SPRY AI Blueprint](${abs('/sample-blueprint')})
- [Illustrative Blueprint scenarios (fictional walkthroughs)](${abs('/scenarios')})
- [Blueprint intake questions](${abs('/intake-questions')})
- [Website terms](${abs('/terms')})
- [Privacy notice](${abs('/privacy')})
- [Refund & cancellation policy](${abs('/refund-policy')})
`);

console.log(`We Keep You Spry site built: ${PAGES.length} hand-written pages, ${LANDING.length} landing pages, ${sitemap.length} sitemap URLs. Internal docs and SQL excluded.`);
