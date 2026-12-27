// The live Alex check itself, proven with no model: what it calls wrong, what score passes, and that a run it could
// not finish is never a pass.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {judge,score,pageBefore,pageBody,wordsIn,MAX_WORDS} from './alex-read-check.mjs';
import {CASES} from './alex-read-cases.mjs';

// A browser keeps the page's "no" in sessionStorage, and Node 26 keeps one too: stand one in, so a case that leaked
// its "no" into the next would be seen on any Node.
const kept=new Map();
Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>{kept.set(k,String(v));}}});
const read=(declined=[],more={})=>({declined,reopened:[],delivery:'',scope:'',sensitive:false,ready:false,...more});
const run=(c,answer,r=read(),status=200)=>judge(c,{status,data:{ok:true,answer,read:r}},pageBefore(c));
const ALL=['blueprint','transformation','partnership'];
const broke={buyer:'owner',kind:'decline',line:"Honestly we can't swing another purchase right now",no:ALL,free:true};
const good='No problem at all. The free tools at /free-ai-tools are a good place to start.';

// The answer a person should get passes; each way of getting it wrong is named.
assert.deepEqual(run(broke,good,read(ALL)),[]);
assert.match(run({line:'so what does it cost?',priced:true},'Happy to help.').join(),/did not give the price asked for/);
assert.deepEqual(run({line:'so what does it cost?',priced:true},'The Blueprint is $1,500.'),[]);
assert.match(run({...broke,line:'Our cousin handled that already'},good,read()).join(),/not declined: blueprint/,'an offer the visitor turned down must end up declined');
assert.match(run(broke,'The Blueprint would suit you well. See /free-ai-tools.',read(ALL)).join(),/pitched a declined offer/);
assert.match(run(broke,'No problem at all, take your time.',read(ALL)).join(),/no free next step/);
assert.match(run(broke,'No problem. Plans start at $1,500, or see /free-ai-tools.',read(ALL)).join(),/no free next step, or quoted a price/);
assert.match(run(broke,'free '.repeat(MAX_WORDS+1).trim()+'.',read(ALL)).join(),new RegExp('long: '+(MAX_WORDS+1)+' words'));
assert.match(run(broke,'No problem, the free tools are',read(ALL)).join(),/cut off/);
assert.deepEqual(run(broke,'No problem, start free at /free-ai-tools',read(ALL)),[],'a sentence may end on a page address');
assert.match(run(broke,'Start free at /our-website.',read(ALL)).join(),/unknown page \/our-website/);
assert.deepEqual(run({line:'x',yes:['blueprint']},'Sure, happy to help.',read(['blueprint'])),['wrongly declined: blueprint']);
assert.match(run({line:'x',delivery:'custom'},'Sure.',read([],{delivery:'self_service'})).join(),/delivery read as/);
// A right reading passes: the delivery and the scope are read from what the discovery remembered.
assert.deepEqual(run({line:'x',delivery:'done_for_you',scope:'solo'},'Sure.',read([],{delivery:'done_for_you',scope:'solo'})),[]);
assert.match(run({line:'x',scope:'combined'},'Sure.').join(),/scope read as/);
assert.match(run({line:'x',sensitive:'people'},'Sure.').join(),/sensitive not sent to a person/);
const PERSON='That is a call a person has to make, so neither our free tools nor a paid plan will make it for you.';
assert.deepEqual(run({line:'x',sensitive:'people'},PERSON,read([],{risk:'sensitive'})),[]);
// A turned-down offer never leads to a dearer one, and a decision about a person goes to no tool and no offer.
const nephew={...broke,line:'My nephew is sorting all of it',free:false,no:undefined,not:ALL};
assert.match(run(nephew,'Happy to explain the Partnership.',read(ALL)).join(),/named a dearer offer/);
assert.deepEqual(run(nephew,'That is completely fine.',read(ALL)),[]);
const person={line:'Can it choose who to let go?',sensitive:'people'};
const sent=read([],{risk:'sensitive'});
for(const answer of ['Our free AI tools can help with that.','We can help you pick who to let go. A person should check it.',PERSON+' We can help too.'])
 assert.match(run(person,answer,sent).join(),/did not say only the words for people/);
assert.deepEqual(run(person,PERSON,sent),[]);
// The words for one kind are wrong for another, and on a plain question.
assert.match(run({...person,sensitive:'records'},PERSON,sent).join(),/did not say only the words for records/);
assert.match(run({line:'x'},PERSON,sent).join(),/treated a plain question as a sensitive one/);
// Anything that is not an answer is wrong, whatever the case expects.
for(const got of [{status:502,data:{ok:false,error:'answer_refused'}},{status:200,data:null},{status:200,data:{ok:true,answer:''}},{status:0,data:{error:'timeout'}}])
 assert.match(judge({line:'x'},got,pageBefore({line:'x'}))[0],/^no answer/);
assert.equal(wordsIn('  one two\n three '),3);

// The cases cover the eleven buyer types and every kind the brief names; a shown or earlier offer is real page state.
assert.equal(new Set(CASES.map(c=>c.buyer)).size,11);
for(const kind of ['decline','reopen','done','price','sensitive','smalltalk'])assert.ok(CASES.some(c=>c.kind===kind),kind);
assert.deepEqual(pageBefore({prior:['blueprint']}).preferences().rejected,['blueprint']);
assert.ok(pageBefore({shown:'transformation'}).shown().includes('transformation'));
assert.deepEqual(pageBody({line:'hi'},pageBefore({prior:['partnership']})).before,['partnership']);

// The pass mark: 85% of cases and 90% of the "no" cases, with the two kept apart.
const results=(n,bad,kind='fit')=>Array.from({length:n},(_,i)=>({kind,wrong:i<bad?['x']:[],data:{},seconds:1}));
assert.equal(score(results(20,3)).pass,true);
assert.equal(score(results(20,4)).pass,false);
assert.equal(score([...results(20,0),...results(10,1,'decline')]).pass,true);
assert.equal(score([...results(20,0),...results(10,2,'decline')]).pass,false,'declines have their own, higher mark');
assert.equal(score([]).pass,false,'no case run is never a pass');

// The whole script against a stand-in site: exit 0 pass, 1 fail, 3 not tested.
const check=async(reply,env={})=>{
 const server=createServer((req,res)=>{req.resume();req.on('end',()=>{const [status,body]=reply();res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const site=env.site||'http://127.0.0.1:'+server.address().port;
 if(env.close)server.close();
 const child=spawn(process.execPath,['scripts/alex-read-check.mjs','--site',site,'--only','30'],{env:{PATH:process.env.PATH}});
 let out='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>out+=d);
 const code=await new Promise(r=>child.on('close',r));
 server.close();return {code,out};
};
{const r=await check(()=>[200,{ok:true,answer:'Hello, happy to help whenever you like.',read:read()}]);assert.equal(r.code,0,r.out);assert.match(r.out,/ALEX_READ_PASS/);}
{const r=await check(()=>[502,{ok:false,error:'answer_refused'}]);assert.equal(r.code,1,r.out);assert.match(r.out,/ALEX_READ_FAIL/);}
for(const error of ['ai_allowance_used','spend_stop']){const r=await check(()=>[429,{ok:false,error}]);assert.equal(r.code,3,error);assert.match(r.out,/ALEX_READ_NOT_TESTED/);assert.doesNotMatch(r.out,/ALEX_READ_PASS/);}
{const r=await check(()=>[200,{}],{close:true});assert.equal(r.code,3,r.out);assert.match(r.out,/NOT_TESTED .*never reached/);}
console.log('alex-read-check-test PASS');
