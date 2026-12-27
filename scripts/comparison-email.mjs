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

export function comparisonEmail({ offers = OFFERS, unsubUrl = `${ORIGIN}/marketing-preferences?unsubscribe=TEST-DRAFT`, mailingAddress = '' } = {}) {
  const subject = 'Holding an agency quote? Check these six lines first';
  const preview = GRID_HEADLINE;
  const link = `${ORIGIN}/${GRID_SLUG}`;
  const blocks = [
    GRID_HEADLINE,
    'Hold your quote up against these six lines before you sign it.',
    ...emailRows(offers).map(r => `${r.label}:\n- ${GRID_COLUMNS[0]}: ${r.agency}\n- ${GRID_COLUMNS[1]}: ${r.blueprint}`),
    `The ${GRID_COLUMNS[1]} is ${gridPrice(offers)}, once. The full comparison puts every line side by side.`,
  ];
  const source = `Agency column: prices and contents published by firms that sell multi-week AI assessments, read ${READ_ON}. Individual firms vary. The sources are on the comparison page.`;
  const address = resolveMailingAddress(mailingAddress);
  const rendered = renderBrandedEmailHtml({
    subject, bodyText: [...blocks, source].join('\n\n'), ctaUrl: link, ctaLabel: 'See the full comparison',
    unsubUrl, mailingAddress: address, ctaAfterBlocks: blocks.length,
  });
  // The preview line an inbox shows next to the subject.
  const html = rendered.replace(/<body[^>]*>/, body => `${body}\n<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview)}</div>`);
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
