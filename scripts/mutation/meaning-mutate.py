"""One mutation case: the test passes on the branch as it is, and goes red with the fix broken. Throwaway branch only."""
import pathlib
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parents[2]
A, L, T = 'server/assessment-research.mjs', 'server/live-tool-research.mjs', 'server/tool-name-reader.mjs'
D, W = 'server/decided-facts.mjs', 'server/blueprint-writer.mjs'
ta, tl, tt = 'scripts/assessment-research-test.mjs', 'scripts/live-tool-research-test.mjs', 'scripts/tool-name-reader-test.mjs'
td, tp = 'scripts/decided-facts-test.mjs', 'scripts/blueprint-plan-test.mjs'
APPEND = None
cases = [
    ('set-aside ignored', A, '&&!aside.some(a=>a.group===x.group&&x.rx.test(a.quote))', '', ta),
    ('word dropped on a product list alone', A, 'matched=intents.filter(x=>x.rx.test(text)&&', 'matched=(byModel?[intents[0]]:intents).filter(x=>x.rx.test(text)&&', ta),
    ('quote need not hold the word', A, '&&x.rx.test(a.quote)', '', ta),
    ('invented quote accepted', L, '&&said.includes(plain(quote)))', ')', tl),
    ('reply with no jobs still read', L, 'aside=jobs.length?parseSetAside(raw,sent):[];', 'aside=parseSetAside(raw,sent);', tl),
    ('set-aside not passed to the research run', A, 'const aside=live.set_aside||[],', 'const aside=[],', tt),
    ('empty tool list beats the words', T, "  if(!found.length){console.warn('tool name reader: no tool read, the word lists answer');return null;}\n", '', tt),
    ('buyer role reading ignored', D, '(buyer&&str(n).toLowerCase()===buyer.toLowerCase())||', '', td),
    ('buyer quote need not be in the intake', D, 'return answerTexts(answers).some(t=>flat(t).includes(quote))?known:null;', 'return known;', td),
    ('buyer quote need not name the role', D, "||!new RegExp(`(?<![\\\\w-])${esc(flat(known))}(?![\\\\w-])`,'i').test(quote)", '', td),
    ('quoted rule kind ignored', D, "return kind?kind==='pass_bar':BAR.test(str(r.topic)+' '+str(r.rule));", "return BAR.test(str(r.topic)+' '+str(r.rule));", td),
    ('rule kind accepted without its quote', D, '&&quote&&flat(r.rule).includes(quote)', '', td),
    ('order path calls the plan stage', W, APPEND, "\n// decidePlan\n", tp),
]

name, f, old, new, test = cases[int(sys.argv[1])]


def run():
    return subprocess.run(['node', test], cwd=root, capture_output=True, text=True, timeout=400)


before = run()
if before.returncode:
    print((before.stdout + before.stderr)[-3000:])
    sys.exit(f'FAIL {name}: {test} is already red before the mutation')
print('unmutated', test, 'PASS')
p = root / f
s = p.read_text()
if old is APPEND:
    p.write_text(s + new)
else:
    if s.count(old) != 1:
        sys.exit(f'FAIL {name}: anchor found {s.count(old)} times in {f}')
    p.write_text(s.replace(old, new))
after = run()
errors = [x for x in after.stderr.splitlines() if 'Error' in x]
if not after.returncode:
    sys.exit(f'GREEN {name} | {test} stayed green with the fix broken')
print('RED', name, '|', test, '|', errors[0][:200] if errors else 'exit ' + str(after.returncode))
