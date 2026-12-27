# Throwaway: one mutation per matrix job. Green = the named test went red.
import os, re, subprocess, sys
want = sys.argv[1]
root = os.getcwd()
api = 'functions/api/concierge.js'
facts = 'server/alex-facts.mjs'
check = 'scripts/alex-read-check.mjs'
links = 'assets/alex-links.js'
CT = 'scripts/concierge-test.mjs'
JT = 'scripts/alex-read-check-test.mjs'
FT = 'scripts/alex-facts-test.mjs'


def test_run(test):
    r = subprocess.run(['node', test], cwd=root, capture_output=True, text=True, timeout=600)
    short = test.split('/')[-1]
    at = re.search(short.replace('.', r'\.') + r':(\d+)', r.stdout + r.stderr)
    return r.returncode, short, at and at.group(1)


def run(name, path, old, new, test=CT):
    if name.split()[0] != want:
        return
    p = root + '/' + path
    orig = open(p).read()
    if orig.count(old) != 1:
        print(name, '-> NOT APPLIED, found', orig.count(old))
        sys.exit(1)
    open(p, 'w').write(orig.replace(old, new))
    code, short, line = test_run(test)
    print(name, '-> exit', code, short, 'line', line)
    sys.exit(0 if code != 0 else 1)


if want == 'control':
    codes = [test_run(t) for t in (CT, JT, FT)]
    print('control ->', codes)
    sys.exit(1 if any(c[0] for c in codes) else 0)

run('A dearer offers not hidden', api, "const dearer=declined.length&&!handsOn?", "const dearer=false?")
run('B hands-on exception removed', api, "const handsOn=wanted==='custom'||wanted==='done_for_you'&&!declined.includes('transformation');", "const handsOn=false;")
run('C no-done-for-you no longer closes the Partnership', api, "wanted==='done_for_you'&&!declined.includes('transformation')", "wanted==='done_for_you'")
run('D exact sensitive words removed', api, "else if(sensitive)notes.push(", "else if(false)notes.push(")
run('E sensitive turn keeps the other notes', api, "if(sensitive&&!asked)return", "if(false)return")
run('G free-tools fact not hidden', facts, "hidden.includes('tools')?''", "false?''")
run('I asked price no longer keeps the offers quotable', api, "const quiet=askedPrice?declined:", "const quiet=")
run('J judge ignores a dearer offer', check, "if(c.not&&", "if(false&&", JT)
run('K judge accepts any sensitive wording', check, "if(c.sensitive&&answer!==PERSON_FIRST[c.sensitive])", "if(false)", JT)
run('L hard stop removed', api, "   if(personFirst){\n", "   if(false){\n")
run('M model answer kept whole', api, 'slice(0,-1)))return reply(200,{ok:true,answer:say,read});', 'slice(0,-1)))return reply(200,{ok:true,answer,read});')
run('N educational context sent', api, "sensitiveNow&&!askedPrice?'':know)", "know)")
run('O sales context sent', api, "+(sensitiveNow&&!askedPrice?'':`", "+(false?'':`")
run('P records read as judging a person', api, "const about=heard?.about||", "const about=")
run('Q same sentence again on the next line', api, "(identifyAlexSignals(line).risk?'people':null)", "(sensitiveNow?'people':null)")
run('R note for the next line removed', api, "if(sensitive==='earlier')notes.push(", "if(sensitive==='earlier')void(")
run('S medical page off the link list', links, ",'/ai-for-medical-practices'", "", FT)
run('T judge accepts person words on a plain question', check, "if(!c.sensitive&&Object.values(PERSON_FIRST).includes(answer))", "if(false)", JT)
run('U words-only sensitive gets no fixed words', api, "(identifyAlexSignals(line).risk?'people':null)", "null")
run('V reading does not settle the line', api, 'if(personFirst&&heard)return', 'if(false)return')
run('W settled even with no reading', api, 'if(personFirst&&heard)return', 'if(personFirst)return')
run('Z one quote is both a no and a yes', 'server/concierge-read.mjs', "data.turns_down.filter(e=>!contradicted(e))", "data.turns_down")
run('X invented track record not refused', api, "if(claimsHistory(answer))return", "if(false)return")
run('Y invented track record kept on the last try', api, "&&!claimsHistory(s)", "")
print('unknown id', want)
sys.exit(1)
