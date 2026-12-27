// Reads the app's source for every limit we put on an AI: a cap or ban sentence in a prompt,
// a code cut of AI output, and a word-list regular expression that reads meaning.
// scripts/ai-limits-ledger-test.mjs compares what this finds with docs/AI-LIMITS.md.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'acorn';

export const DIRS = ['server', 'functions', 'scheduler', 'assets'];

const BAN = /\b(do not|don't|never|only|at most|no more than|no fewer than|fewer than|at least|maximum|must not|may not|cannot|can't|not allowed|forbidden|limit(?:ed)? to|up to \d+|exactly \d+|under \d+|\d+ words|omit|refuse|avoid|no (?:new|other|outside|tool|product|vendor|price|link|URL|guess))\b/i;
const PROMPT_NAME = /(?:_SYSTEM|_PROMPT|_RULES?|_INSTRUCTIONS|Prompt)$/;
const ERROR_CALL = /(?:Error|^fail|^reject|^bad|^refuse|^warn|^error|^log)$/i;

export function appFiles(root) {
  const out = [];
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) { if (name !== 'node_modules' && name !== 'vendor') walk(path); }
      else if (/\.(?:m?js|cjs)$/.test(name)) out.push(path);
    }
  };
  for (const dir of DIRS) walk(join(root, dir));
  return out.sort().map(path => ({ file: relative(root, path), source: readFileSync(path, 'utf8') }));
}

const calleeName = node => node?.type === 'Identifier' ? node.name
  : node?.type === 'MemberExpression' ? node.property.name || '' : '';

// The name a reader would use for "where this lives": the top-level declaration.
function holderOf(statement) {
  const node = statement.type.startsWith('Export') ? statement.declaration : statement;
  if (!node) return 'export';
  if (node.id?.name) return node.id.name;
  if (node.type === 'VariableDeclaration') return node.declarations.map(d => d.id.name || 'const').join(',');
  if (node.type === 'ExpressionStatement') return 'top-level';
  return statement.type === 'ExportDefaultDeclaration' ? 'export default' : 'top-level';
}

const oneLine = text => text.replace(/\s+/g, ' ').trim();
export const sentences = text => text.split(/(?<=[.;!?])\s+(?=[A-Z"'(\[{])|\n+/).map(oneLine).filter(Boolean);

// A word list: three or more alternatives that are words, not character classes or symbols.
export const wordAlternatives = pattern => pattern.split('|')
  .filter(part => /(?:^|[^\\a-z])[a-z]{3,}/i.test(part.replace(/\\[bBsSdDwW]/g, ' '))).length;

export function scanSource(source, file) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = { file, bans: [], regexes: [], cuts: [], prompt: false };
  const lineAt = at => source.slice(0, at).split('\n').length;
  for (const statement of ast.body) {
    // A file that imports the model router, or calls the Workers AI binding, is sending a prompt.
    if (statement.type === 'ImportDeclaration') {
      if (/ai-providers/.test(statement.source.value)) found.prompt = true;
      continue;
    }
    const holder = holderOf(statement);
    if (PROMPT_NAME.test(holder)) found.prompt = true;
    const visit = (node, inError) => {
      if (!node || typeof node.type !== 'string') return;
      const error = inError || node.type === 'ThrowStatement'
        || ((node.type === 'CallExpression' || node.type === 'NewExpression') && ERROR_CALL.test(calleeName(node.callee)));
      let text = null;
      if (node.type === 'Literal' && typeof node.value === 'string') text = node.value;
      if (node.type === 'TemplateLiteral') text = node.quasis.map(q => q.value.cooked ?? q.value.raw).join('{}');
      if (text !== null) {
        if (/\bYou are\b|generativelanguage\.googleapis\.com|api\.anthropic\.com|\/chat\/completions/.test(text)) found.prompt = true;
        if (!error) for (const s of sentences(text)) if (/\s/.test(s) && BAN.test(s)) found.bans.push({ holder, text: s, line: lineAt(node.start) });
      }
      if (node.type === 'CallExpression' && node.callee.property?.name === 'run' && node.callee.object?.property?.name === 'AI') found.prompt = true;
      if (node.type === 'Property' && !node.computed) {
        const key = node.key.name ?? node.key.value;
        if (key === 'system') found.prompt = true;
        if (key === 'role' && node.value.value === 'system') found.prompt = true;
        if (key === 'maxItems' && node.value.type === 'Literal') found.cuts.push({ holder, size: `maxItems ${node.value.value}`, line: lineAt(node.start) });
      }
      if (node.type === 'Literal' && node.regex && wordAlternatives(node.regex.pattern) >= 3) found.regexes.push({ holder, pattern: node.regex.pattern, line: lineAt(node.start) });
      if (node.type === 'NewExpression' && node.callee.name === 'RegExp' && typeof node.arguments[0]?.value === 'string' && wordAlternatives(node.arguments[0].value) >= 3) {
        found.regexes.push({ holder, pattern: node.arguments[0].value, line: lineAt(node.start) });
      }
      if (node.type === 'CallExpression' && ['slice', 'substring'].includes(node.callee.property?.name) && node.arguments[0]?.value === 0 && node.arguments[1]) {
        const end = node.arguments[1];
        const size = end.type === 'Literal' && end.value >= 2 ? String(end.value)
          : end.type === 'Identifier' && /^[A-Z][A-Z0-9_]+$/.test(end.name) ? end.name : null;
        if (size) found.cuts.push({ holder, size, line: lineAt(node.start) });
      }
      for (const key of Object.keys(node)) {
        const child = node[key];
        if (Array.isArray(child)) child.forEach(c => visit(c, error));
        else if (child && typeof child.type === 'string') visit(child, error);
      }
    };
    visit(statement, false);
  }
  return found;
}
