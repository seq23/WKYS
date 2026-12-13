// Search Readiness item i10: docs/cost/zero-paid-llm.md exists and CLAUDE.md says "nothing paid",
// with a test that reads both and confirms config/llm_routing.json pins $0 with no paid fallback.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(resolve(root, rel), 'utf8');

assert.ok(existsSync(resolve(root, 'CLAUDE.md')), 'CLAUDE.md must exist');
const claude = read('CLAUDE.md');
assert.match(claude, /nothing paid/i, 'CLAUDE.md must say "nothing paid"');
assert.ok(claude.includes('docs/cost/zero-paid-llm.md'), 'CLAUDE.md must point at docs/cost/zero-paid-llm.md');
assert.ok(claude.includes('model-plan:check'), 'CLAUDE.md must name model-plan:check');

assert.ok(existsSync(resolve(root, 'docs/cost/zero-paid-llm.md')), 'docs/cost/zero-paid-llm.md must exist');
const costDoc = read('docs/cost/zero-paid-llm.md');
assert.match(costDoc, /nothing paid/i, 'docs/cost/zero-paid-llm.md must state the nothing-paid policy');
assert.ok(costDoc.includes('config/llm_routing.json'), 'docs/cost/zero-paid-llm.md must name config/llm_routing.json');
assert.ok(costDoc.includes('model-plan.allow.json'), 'docs/cost/zero-paid-llm.md must name model-plan.allow.json');

const routing = JSON.parse(read('config/llm_routing.json'));
assert.equal(routing.policy?.max_cost_usd, 0, 'config/llm_routing.json must pin max_cost_usd to 0');
assert.equal(routing.policy?.paid_fallback, false, 'config/llm_routing.json must keep paid_fallback false');
assert.equal(routing.owner_policy?.doc, 'docs/cost/zero-paid-llm.md', 'config/llm_routing.json must reference docs/cost/zero-paid-llm.md');

const pkg = JSON.parse(read('package.json'));
assert.ok(pkg.scripts?.['model-plan:check'], 'package.json must define model-plan:check');

console.log('zero-paid-llm-test: CLAUDE.md, docs/cost/zero-paid-llm.md, config/llm_routing.json and model-plan:check verified.');
