// Writes the agency-comparison email (server/comparison-email.mjs) as a draft: nothing here sends or
// schedules. `node scripts/comparison-email.mjs <folder>` writes email.html, email.txt and subject.txt there.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { comparisonEmail } from '../server/comparison-email.mjs';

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
