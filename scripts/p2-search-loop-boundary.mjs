// Shared workflow commit hook. Keep discovered output in the workflow report;
// no repository mutation or push is authorized by a Search Loop run.
import {execFileSync} from 'node:child_process';
import {acceptedQuestions} from './p2-publication.mjs';
await acceptedQuestions();
const changed=execFileSync('git',['status','--porcelain','-z','--untracked-files=all'],{encoding:'utf8'}).split('\0').filter(Boolean);
// Any changes require a separate governed import/acceptance artifact. This also
// prevents a provider from rewriting accepted content or protected application files.
if(changed.some(line=>!line.slice(3).startsWith('.search-loop-engine/')&&!line.slice(3).startsWith('.search-loop-run.log')))console.log('Search Loop outputs remain in the workflow report; no commit or push performed.');
else console.log('No repository changes; no commit or push performed.');
