// A buyer unsure about a dashboard gets the one our page promises, when the expert rule picks a page; a clear no,
// a phone, a zero budget on a new domain and an email-only pick change nothing (her yes 27 Dec 2026).
import assert from 'node:assert/strict';
import {homePick,unsurePick,legacyProjection,UNSURE_DASH_LINES} from '../assets/intake-v2.js';
import {dashboardPage,securityFrame} from '../server/module-frames.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {laneAnswers} from '../server/blueprint-lanes.mjs';
import {fixtureKits} from './kit-fixture-kits.mjs';

const tech=['github','terminal','cloudflare','api_key'];
const owner={c1:'owner',daily_view:'not_sure',c27:tech,site_has:'yes',domain_login:'me'};
const home=v=>unsurePick(v)?.home||null;
assert.equal(home(owner),'keep_site','unsure, with a site and its login: the site keeps and gets the page');
assert.equal(home({...owner,site_has:'no_need'}),'new_domain','unsure with no site: a new web address');
assert.equal(home({...owner,daily_view:['bills_due'],dash_home:'not_sure'}),'keep_site','"Not sure" on the home is unsure too');
assert.equal(home({c1:'individual',daily_view:'not_sure',c27:tech}),'page','household with the basics: the page');
assert.equal(dashboardPage(owner),true);
assert.equal(homePick(owner).decided,true,'the buyer is told we picked it');
for(const [why,v] of [
 ['email only is a clear no',{...owner,dash_home:'email_only'}],
 ['the practice software is a clear no',{...owner,dash_home:'practice'}],
 ['they said a morning email',{...owner,daily_how:['morning_email']}],
 ['a phone cannot host a page',{...owner,device:'phone'}],
 ['no computer cannot host a page',{...owner,i2_computer:'none'}],
 ['health records stay in practice software',{...owner,c7b:['hipaa']}],
 ['a zero budget is never sent to buy a domain',{...owner,site_has:'no_need',c14:'zero'}],
 ['the expert rule picks email only',{...owner,c27:['github']}],
 ['a blank home and a definite daily view change nothing',{...owner,daily_view:['bills_due']}],
 ['inside a company there is no personal-account page',{...owner,c1:'pe'}],
 ['a household phone',{c1:'individual',daily_view:'not_sure',c27:tech,device:'phone'}],
]){assert.equal(home(v),null,why);assert.equal(dashboardPage(v),false,why);}

// The personal side of a combined buyer has no dashboard files, so it lists no Cloudflare account for one either.
const combined={v2:{c1:'combined',daily_view:'not_sure',daily_view_personal:'not_sure',c27:tech,site_has:'yes',domain_login:'me'}};
assert.equal(unsurePick(laneAnswers(combined,'personal').v2),null,'combined personal side');
assert.ok(!JSON.stringify(securityFrame(laneAnswers(combined,'personal'))).includes('cloudflare_account'),'no Cloudflare row on the personal side');
assert.match(JSON.stringify(legacyProjection(owner)),/Dashboard home \(we picked\)/,'the writer is told');

// Real kits: the set-up steps and the page ship, and YOUR-SETUP names the domain cost.
const amendTo=patch=>a=>a.v2?{...a,v2:{...a.v2,...patch}}:{...a,...patch};
const kitFor=async(patch)=>(await fixtureKits('buyer-owner',{n:4,amend:amendTo(patch)})).kits[0].files;
const picked={c27:tech,site_has:'no_need',c14:'under_100'};
const yes=await kitFor(picked),no=await kitFor({...picked,dash_home:'email_only'});
assert.ok(Object.keys(yes).some(f=>f.startsWith('dashboard/')),'the dashboard files ship');
assert.ok(!Object.keys(no).some(f=>f.startsWith('dashboard/')),'a clear no ships none');
assert.match(yes['YOUR-SETUP.md'],/A private page only you can open, on a new web address \(about \$10 a year\)/);
assert.doesNotMatch(no['YOUR-SETUP.md'],/A private page only you can open/);
assert.match(yes['dashboard/SETUP.md']||'',/Cloudflare/,'set-up steps are in the kit');

// The Blueprint line: named in "First five weeks". Page 1 is full (CI, 27 Dec 2026: with it there page 1 printed on two sheets).
const {approved,answers}=await fixtureKits('buyer-owner',{n:4});
const html=patch=>blueprintVolumes(approved,{answers:amendTo(patch)(answers)}).blueprint.html;
const weeks=h=>(h.split('id="blueprint-first-five-weeks"')[1]||'').split('</section>')[0];
assert.ok(weeks(html(picked)).includes('<b>Your dashboard:</b>'),'the line prints in First five weeks');
assert.ok(!html({...picked,dash_home:'email_only'}).includes('<b>Your dashboard:</b>'),'not for a clear no');
assert.ok(!Object.values(UNSURE_DASH_LINES).some(t=>/morning/i.test(t)),'no morning-email promise in the line');
console.log('unsure-dashboard-test: ok');
