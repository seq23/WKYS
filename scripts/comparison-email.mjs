// The agency-comparison marketing email, built from the same rows as the landing and home pages
// (site/comparison-grid.mjs). It renders a draft only: nothing here sends, schedules or adds it to the
// drip. `node scripts/comparison-email.mjs <folder>` writes email.html, email.txt and subject.txt there.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OFFERS } from '../site/data.mjs';
import { GRID_SLUG, GRID_HEADLINE, GRID_COLUMNS, READ_ON, emailRows, gridPrice } from '../site/comparison-grid.mjs';
import { renderBrandedEmailHtml, resolveMailingAddress, escapeHtml } from '../server/referral-codes.mjs';

const ORIGIN = 'https://wekeepyouspry.com';

// The site's forest, oat and lime, in this email only: the shared template keeps its colours for every
// other email.
const PALETTE = { '#0f172a': '#14251e', '#b5f23d': '#d9fca0', '#f1f5f9': '#f6f4eb' };
const SLOT = '[grid]';

// The grid as a real table with inline colours, so Gmail, Apple Mail and Outlook all draw three columns,
// down to a 320 px phone. The wider sizes in the style block are extra: a reader without it loses nothing.
export function emailTable(rows) {
  const base = 'padding:9px 5px;border-top:1px solid #d4d8cc;vertical-align:top;text-align:left;line-height:1.35;';
  const cell = (tag, text, { bg, color, size, weight = 400, extra = '', attrs = '' }) =>
    `<${tag}${attrs} bgcolor="${bg}" style="${base}background:${bg};color:${color};font-size:${size}px;font-weight:${weight};${extra}">${escapeHtml(text)}</${tag}>`;
  const head = (text, width, bg, color) => cell('th', text, { bg, color, size: 12, weight: 700, attrs: ` scope="col" width="${width}" class="c"` });
  const body = rows.map(r => {
    const price = r.id === 'price';
    const c = price ? '' : ' class="c"';
    const extra = price ? 'border-top:3px solid #14251e;' : '';
    return `<tr data-row="${r.id}">${cell('th', r.label, { bg: '#ffffff', color: '#14251e', size: price ? 17 : 12, weight: 700, extra, attrs: ` scope="row"${c}` })}${cell('td', r.agency, { bg: '#ffffff', color: '#536258', size: price ? 15 : 13, weight: price ? 700 : 400, extra, attrs: c })}${cell('td', r.blueprint, { bg: '#14251e', color: price ? '#d9fca0' : '#f6f4eb', size: price ? 22 : 13, weight: 700, extra, attrs: c })}</tr>`;
  }).join('');
  return `<table class="agency-mail" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;border-collapse:collapse;margin:0 0 20px;word-wrap:break-word;"><thead><tr>${head('Compare', '33%', '#ffffff', '#536258')}${head(GRID_COLUMNS[0], '31%', '#ffffff', '#536258')}${head(GRID_COLUMNS[1], '36%', '#14251e', '#d9fca0')}</tr></thead><tbody>${body}</tbody></table>`;
}

// A change to the shared template must stop the draft, never drop the grid or the colours quietly.
function swapOnce(html, find, put) {
  if (!find.test(html)) throw Error(`NAMED STOP [EMAIL_TEMPLATE_CHANGED] the shared email template no longer has ${find}`);
  return html.replace(find, () => put);
}

export function comparisonEmail({ offers = OFFERS, unsubUrl = `${ORIGIN}/marketing-preferences?unsubscribe=TEST-DRAFT`, mailingAddress = '' } = {}) {
  const subject = 'Holding an agency quote? Check these six lines first';
  const preview = GRID_HEADLINE;
  const link = `${ORIGIN}/${GRID_SLUG}`;
  const intro = [GRID_HEADLINE, 'Hold your quote up against these six lines before you sign it.'];
  const outro = `The ${GRID_COLUMNS[1]} is ${gridPrice(offers)}, once. The full comparison puts every line side by side.`;
  const rows = emailRows(offers);
  // The plain-text version has no table, so each row is its own short list.
  const blocks = [...intro, ...rows.map(r => `${r.label}:\n- ${GRID_COLUMNS[0]}: ${r.agency}\n- ${GRID_COLUMNS[1]}: ${r.blueprint}`), outro];
  const source = `Agency column: prices and contents published by firms that sell multi-week AI assessments, read ${READ_ON}. Individual firms vary. The sources are on the comparison page.`;
  const address = resolveMailingAddress(mailingAddress);
  const rendered = renderBrandedEmailHtml({
    subject, bodyText: [...intro, SLOT, outro, source].join('\n\n'), ctaUrl: link, ctaLabel: 'See the full comparison',
    unsubUrl, mailingAddress: address, ctaAfterBlocks: intro.length + 2,
  });
  // The preview line an inbox shows next to the subject.
  let html = swapOnce(rendered, /<p style="[^"]*">\[grid\]<\/p>/, emailTable(rows));
  html = swapOnce(html, /padding:24px 12px;/, 'padding:16px 6px;');
  html = swapOnce(html, /<td style="padding:28px 28px 24px;">/, '<td class="mail-body" style="padding:22px 12px;">');
  html = swapOnce(html, /<\/head>/, '<style>@media (min-width:520px){.mail-body{padding:28px!important}.agency-mail .c{font-size:15px!important;padding:12px!important}}</style></head>');
  for (const [from, to] of Object.entries(PALETTE)) html = html.replaceAll(from, to);
  html = html.replace(/<body[^>]*>/, body => `${body}\n<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview)}</div>`);
  const text = `${blocks.join('\n\n')}\n\nSee the full comparison: ${link}\n\n${source}\n\nQuestions: hello@wekeepyouspry.com\n\nWe Keep You Spry\nUnsubscribe: ${unsubUrl}\n${address}\n`;
  return { subject, preview, html, text, link };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const out = process.argv[2];
  if (!out) { console.error('NAMED STOP [NO_FOLDER] give the folder to write the draft into'); process.exit(2); }
  const mail = comparisonEmail();
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'email.html'), mail.html);
  writeFileSync(join(out, 'email.txt'), mail.text);
  writeFileSync(join(out, 'subject.txt'), `Subject: ${mail.subject}\nPreview: ${mail.preview}\n`);
  console.log(`draft written to ${out} (nothing sent)`);
}
