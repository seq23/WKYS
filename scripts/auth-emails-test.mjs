// The Supabase Auth emails a paying customer gets (first sign-in invite, sign-in link), and the welcome that points at them.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NOTICE_SUBJECT,noticeText} from '../server/fulfillment.mjs';
import {desiredAuthConfig,renderAuthEmail,compare,INVITE_SUBJECT,LINK_SECONDS} from './activation/auth-emails.mjs';

const c=desiredAuthConfig();
// Only these fields are ever written: never SMTP credentials, never sign-up or MFA settings (who can get in is unchanged).
assert.deepEqual(Object.keys(c).sort(),['mailer_subjects_invite','mailer_subjects_magic_link','mailer_templates_invite_content','mailer_templates_magic_link_content','site_url','smtp_sender_name','uri_allow_list']);
assert.equal(c.site_url,'https://wekeepyouspry.com');assert.equal(c.uri_allow_list,'https://wekeepyouspry.com/**');
for(const k of ['mailer_templates_invite_content','mailer_templates_magic_link_content']){
 const h=c[k];
 assert.equal(h.split('{{ .ConfirmationURL }}').length,2,k+': exactly one link to the sign-in URL');
 assert.match(h,/href="\{\{ \.ConfirmationURL \}\}"/,k+': the button carries the sign-in URL');
 assert.doesNotMatch(h,/You've been invited|localhost|\{\{ \.SiteURL \}\}/i,k);
 if(k==='mailer_templates_magic_link_content')assert.match(h,/\{\{ \.Token \}\}/,k+': magic link email must include the 6-digit code');
 else assert.doesNotMatch(h,/\{\{ \.Token \}\}/i,k+": the invite never shows a code (only the hidden per-send value)");
 assert.doesNotMatch(h.replace(/We Keep You Spry|we keep you spry\./g,''),/\bSPRY\b/i,k+': the business is "We Keep You Spry", never SPRY alone');
 assert.doesNotMatch(h,/<script|<style|background:#fff|color:#000/i,k+': inline, dark-mode safe');
}
for(const s of [c.mailer_subjects_invite,c.mailer_subjects_magic_link])assert.match(s,/We Keep You Spry/);
assert.match(c.mailer_templates_magic_link_content,/expires in 1 hour/);assert.equal(LINK_SECONDS,3600);
// compare() refuses a project whose link expiry differs from what the email claims.
const live={...c,mailer_otp_exp:3600};assert.ok(compare(live).every(([,v])=>v==='MATCH'));
assert.equal(compare({...live,mailer_otp_exp:86400}).find(([k])=>k==='mailer_otp_exp')[1],'DIFF');
assert.equal(compare({...live,site_url:'http://localhost:3000'}).find(([k])=>k==='site_url')[1],'DIFF');
assert.equal(compare(null).filter(([,v])=>v==='MATCH').length,0,'an unread config is never a match');
const r=renderAuthEmail('invite',{email:'buyer@example.invalid',url:'https://example.invalid/verify?t=1'});
assert.equal(r.subject,INVITE_SUBJECT);assert.match(r.html,/buyer@example\.invalid/);assert.doesNotMatch(r.html,/\{\{/);
assert.throws(()=>renderAuthEmail('recovery',{email:'x',url:'y'}),/UNKNOWN_AUTH_EMAIL/);
// The $1,500 welcome tells the buyer which email holds the first sign-in link: it must name the invite's real subject.
const welcome=readFileSync(new URL('../supabase/customer-welcome-emails.sql',import.meta.url),'utf8');
assert.ok(welcome.includes('"'+INVITE_SUBJECT+'"'),'welcome names an invite subject that does not exist');
// The page Stripe returns to after payment names the same first sign-in email, by its real subject.
const returned=readFileSync(new URL('../assessment-return.html',import.meta.url),'utf8');
assert.ok(returned.includes('&ldquo;'+INVITE_SUBJECT+'&rdquo;'),'after-payment page names an invite subject that does not exist');
// The private-workspace update notice: WKYS name, the audience's own sign-in route, no 'SPRY' alone.
for(const x of [NOTICE_SUBJECT,noticeText('/client')])assert.doesNotMatch(x.replace(/We Keep You Spry/g,''),/\bSPRY\b/,x);
assert.match(noticeText('/partner'),/Sign in to see it: https:\/\/wekeepyouspry\.com\/partner\n/);
console.log('auth email tests: templates, fields written, expiry claim, welcome-to-invite link ok');
// Founder walk 34 (20 Dec 2026): "it doesnt tell my blueprint is ready and it doesnt clearly above the fold say there is a link
// to go right to the page it only shows the code and is confusing". The button leads, says where it goes, and the code is small below.
{const h=c.mailer_templates_magic_link_content;const btn=h.indexOf('href="{{ .ConfirmationURL }}"'),code=h.indexOf('{{ .Token }}'),head=h.indexOf('<h1');
 assert.ok(head>0&&head<btn&&btn<code,'heading, then the button, then the code');
 assert.match(h.slice(0,btn),/go straight to your private workspace/i,'the lines above the button say where it goes');
 assert.match(h.slice(0,btn),/Blueprint/,'the lines above the button mention the Blueprint');
 const fs=Number(h.slice(h.lastIndexOf('<p',code),code).match(/font-size:(\d+)px/)?.[1]);assert.ok(fs&&fs<=20,'the code is small (<=20px), never the headline');
 assert.ok(Number(h.slice(h.lastIndexOf('<a ',btn),btn+200).match(/font-size:(\d+)px/)?.[1])>=16,'the button text is big enough to press');
 assert.doesNotMatch(h.slice(0,btn),/OPTION|six-digit|code/i,'no code talk above the button');
 assert.doesNotMatch(h,/color:#(?!d9fca0)[0-9a-f]{3,6}/i,'only the button sets a text colour (dark-mode safe)');
 assert.match(c.mailer_subjects_magic_link,/^Open your We Keep You Spry workspace$/);}
// Her words 20 Dec 2026: "the links show up below the 3 dots in the email fold and its confusing what to do with the code".
// Gmail threads same-subject mail and folds repeated text under "...", the button with it. Each send carries a value only that
// send has ({{ .TokenHash }}, in a hidden first line), the button is the first thing after the heading, and the code line is plain.
// Supabase's docs list .Token/.TokenHash as the only per-send variables and do not document subject templating, so the subject
// stays fixed and never carries the code.
for(const [name,h] of [['magic link',c.mailer_templates_magic_link_content],['invite',c.mailer_templates_invite_content]]){
 const pre=h.indexOf('{{ .TokenHash }}'),head=h.indexOf('<h1'),btn=h.indexOf('href="{{ .ConfirmationURL }}"');
 assert.ok(pre>=0&&pre<head,name+': a per-send value sits in a hidden first line, before the heading');
 assert.match(h.slice(0,pre+20),/display:none/,name+': the per-send line is hidden from view');
 const between=h.slice(h.indexOf('</h1>'),btn).replace(/<[^>]+>/g,' ').trim();
 assert.ok(between.length<200,name+': only a short sentence sits between the heading and the button, never a wall that folds it');
 assert.doesNotMatch(c.mailer_subjects_magic_link+c.mailer_subjects_invite,/\{\{/,'no template variable (never the code) in a subject');}
{const h=c.mailer_templates_magic_link_content;
 assert.match(h,/Button not working\? Go to the <a href="[^"]+">sign-in page<\/a> and enter this code/,'the code line is plain words with a link to the sign-in page');
 // The code line links back to the page the person asked from (founder or client), never always the client page.
 assert.match(h,/Go to the <a href="\{\{ \.RedirectTo \}\}">sign-in page<\/a>/,'the code line links to the page the sign-in was asked from');
 assert.doesNotMatch(h,/different device/i,'no "different device" wording');}
{const r=renderAuthEmail('magic_link',{email:'a@b.test',url:'https://x.test/l'}).html;assert.doesNotMatch(r,/\{\{/,'a TEST copy has every variable filled in');}
