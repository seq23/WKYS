#!/usr/bin/env node
// The quarterly vendor check (PD23): rows past 180 days or undated fail it by name, an empty library is a named stop,
// and a fresh library passes.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {freshness} from './vendor-prices-freshness.mjs';

const DAY=86400000,now=Date.parse('2027-04-01T14:00:00Z');
const row=(product,daysOld)=>({product,checked_at:new Date(now-daysOld*DAY).toISOString().slice(0,10)});

// Fresh library passes and still prints its census line.
let r=freshness([row('A',10),row('B',30)],now);
assert.equal(r.code,0);
assert.match(r.lines[0],/^OUTPUT 2 vendor rows read$/);

// 181 days: re-check due, named, failing; 180 days is the last day it still prints a price (stale, not re-check).
r=freshness([row('Old Tool',181),row('Edge Tool',180),row('Fine',5)],now);
assert.equal(r.code,1);
assert.deepEqual(r.recheck.map(s=>s.split(' (')[0]),['Old Tool']);
assert.ok(r.stale.some(s=>s.startsWith('Edge Tool')));
assert.ok(r.lines.some(l=>l.includes('VENDOR_RECHECK_DUE')&&l.includes('Old Tool')));

// No readable date, or a future date, is re-check due, never fresh.
r=freshness([{product:'No Date',checked_at:''},{product:'Future',checked_at:'2099-01-01'}],now);
assert.equal(r.code,1);
assert.equal(r.recheck.length,2);

// Rule 0: an empty library is a named stop, never a pass.
r=freshness([],now);
assert.equal(r.code,2);
assert.ok(r.lines.some(l=>l.includes('VENDOR_PRICES_EMPTY')));

// The real CLI exits with the counts' code (today's library is fresh).
const cli=spawnSync(process.execPath,[fileURLToPath(new URL('./vendor-prices-freshness.mjs',import.meta.url))],{encoding:'utf8',env:{...process.env,GITHUB_STEP_SUMMARY:''}});
const real=freshness();
assert.equal(cli.status,real.code);
assert.match(cli.stdout+cli.stderr,/OUTPUT \d+ vendor rows read/);

console.log('Vendor quarterly check: past 180 days or undated is VENDOR_RECHECK_DUE, empty is a named stop, fresh passes.');
