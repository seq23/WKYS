// Deletion reminders and the unsubmitted-intake confirmation (PD65 step 4, PD66, PD72; supabase/deletion-emails-v7.sql).
// Built from dates only: no answer, Blueprint, business or workflow text is an input here, so none can reach an email.
// The lifecycle sender (server/launch.mjs) appends the private-workspace link and the sign-off. The files_deleted
// confirmation stays in server/files-deleted-email.mjs. Dates print in Central time, as the portal does.
import {plainDate,daysUntil} from '../assets/blueprint-view.js';
import {line} from './line-sets.mjs';
import {IMPLEMENTATION_TOTAL_CENTS,usd} from './prices.mjs';

const DAY=86400000;
const ISO=/^\d{4}-\d{2}-\d{2}[T ][\d:.]+(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
const at=v=>{const s=typeof v==='string'?v.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'):'';if(!ISO.test(s)||!Number.isFinite(Date.parse(s)))throw Error('DELETION_DATE_UNREADABLE');return Date.parse(s);};
const day=ms=>plainDate(new Date(ms).toISOString());

// Her ask 20 Dec 2026: more emails between day 1 and day 14, and one a day for the last three days. These five go to every buyer,
// downloaded or not (a downloaded buyer gets no "save them now" line). The days are Central calendar days after delivery.
export const DELIVERY_DRIP_KINDS=Object.freeze(['delivery_drip_day3','delivery_drip_day8','delivery_drip_days_left_3','delivery_drip_days_left_2','delivery_drip_last_day']);
export const DELETION_EMAIL_KINDS=Object.freeze(['files_reminder_daily',...DELIVERY_DRIP_KINDS,'intake_autosave_reminder','intake_autosave_deleted']);
export const DELETION_EMAIL_SUBJECTS=Object.freeze({
 files_reminder_daily:'Reminder: save your Blueprint files',
 delivery_drip_day3:'Your Blueprint: have you opened your files?',
 delivery_drip_day8:'Your Blueprint files: about a week left',
 delivery_drip_days_left_3:'3 days left to save your Blueprint files',
 delivery_drip_days_left_2:'2 days left to save your Blueprint files',
 delivery_drip_last_day:'Last day to save your Blueprint files',
 intake_autosave_reminder:'Your saved intake has not been submitted',
 intake_autosave_deleted:'Your unsubmitted intake answers were deleted'
});

const DRIP_OPENING={
 delivery_drip_day3:d=>`A quick check-in on your Blueprint, delivered a few days ago.`,
 delivery_drip_day8:d=>`About a week left of your 14 days to download your files.`,
 delivery_drip_days_left_3:d=>`3 days left to download your files.`,
 delivery_drip_days_left_2:d=>`2 days left to download your files.`,
 delivery_drip_last_day:d=>`Today is your last full day to download your files.`
};
// The days left each email is true for (Central calendar days); a job that runs on another day, or for an older delivery that a
// revised one has replaced, is stale and never sent (the sender skips it).
const DRIP_DAYS_LEFT={delivery_drip_days_left_3:[3,3],delivery_drip_days_left_2:[2,2],delivery_drip_last_day:[1,1]};
// The one post-delivery email that names the optional next step (her ruling 27 Dec 2026), after the file notice, once: a
// free or comped Blueprint has no eligible payment, so no amount of credit is ever promised here.
const DRIP_OFFER=`Rather have it built with you? Our team can do it with you on a 30-day schedule for ${usd(IMPLEMENTATION_TOTAL_CENTS)}, and an eligible Blueprint payment counts toward it. See “Your next step” at the end of your Blueprint.`;
// latestDeliveredAt: the latest delivery (its own 14-day window). lastEditAt: the intake's last saved change.
// link: the private-workspace link the pinned reminder line names (PD66).
export function deletionEmail(kind,{latestDeliveredAt,lastEditAt,deletedAt,link,now=Date.now(),downloaded=false}={}){
 if(DELIVERY_DRIP_KINDS.includes(kind)){
  const goes=at(latestDeliveredAt)+14*DAY;
  if(goes<=now)throw Error('WINDOW_CLOSED');
  if(typeof link!=='string'||!/^https:\/\//.test(link))throw Error('LINK_MISSING');
  const left=daysUntil(new Date(goes).toISOString(),now),want=DRIP_DAYS_LEFT[kind];
  if(want&&!(left>=want[0]&&left<=want[1]))throw Error('WINDOW_STALE');
  const d=day(goes);
  return {subject:DELETION_EMAIL_SUBJECTS[kind],text:['Hello,','',DRIP_OPENING[kind](d),
   downloaded?`You have already downloaded your files, so there is nothing more to do. They are deleted on ${d}.`:line('files_reminder_daily').replace('{date}',d).replace('{link}',link),
   'After that date, the copy you saved is the only copy we can give you, and we can’t resend it.',
   ...(kind==='delivery_drip_day8'?['',DRIP_OFFER]:[])].join('\n')};
 }
 if(kind==='files_reminder_daily'){
  const goes=at(latestDeliveredAt)+14*DAY;
  if(goes<=now)throw Error('WINDOW_CLOSED');
  if(typeof link!=='string'||!/^https:\/\//.test(link))throw Error('LINK_MISSING');
  return {subject:DELETION_EMAIL_SUBJECTS[kind],text:['Hello,','',
   line('files_reminder_daily').replace('{date}',day(goes)).replace('{link}',link),
   'After that date, the copy you saved is the only copy we can give you, and we can’t resend it.',
   'We’ll keep reminding you until you download your files.'].join('\n')};
 }
 if(kind==='intake_autosave_reminder'){
  const goes=at(lastEditAt)+30*DAY;
  if(goes<=now)throw Error('WINDOW_CLOSED');
  return {subject:DELETION_EMAIL_SUBJECTS[kind],text:['Hello,','',
   'Your Blueprint intake is saved but not submitted yet.',
   `We delete intake answers that are never submitted 30 days after the last change, so the answers you’ve saved will be deleted on ${day(goes)}.`,
   'To keep them, open your private workspace (link below) and submit your intake. Saving any change starts the 30 days again.'].join('\n')};
 }
 if(kind==='intake_autosave_deleted'){
  return {subject:DELETION_EMAIL_SUBJECTS[kind],text:['Hello,','',
   `The intake answers you saved but didn’t submit were deleted on ${day(at(deletedAt))}, 30 days after your last change.`,
   'Your purchase is still active. You can start your intake again from your private workspace (link below).'].join('\n')};
 }
 throw Error('UNKNOWN_DELETION_EMAIL');
}

// The one small revision line in the day-1 "your Blueprint is ready" email (her words 20 Dec 2026: "one small note in the day 1 email",
// no separate revision reminder). From spry_order_windows only: shown while the free revision is still open and unused; no line when it
// was used, the 7 days are over, the order is on earlier terms or the dates could not be read.
export function revisionNote(w,now=Date.now()){
 if(!w||typeof w!=='object'||w.applies!==true||w.revision_used!==false||typeof w.revision_until!=='string')return '';
 const ms=Date.parse(w.revision_until);
 if(!Number.isFinite(ms)||ms<=now)return '';
 return line('email_revision_note').replace('{date}',plainDate(w.revision_until));
}
