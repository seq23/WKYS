// Deletion reminders and the unsubmitted-intake confirmation (PD65 step 4, PD66, PD72; supabase/deletion-emails-v7.sql).
// Built from dates only: no answer, Blueprint, business or workflow text is an input here, so none can reach an email.
// The lifecycle sender (server/launch.mjs) appends the private-workspace link and the sign-off. The files_deleted
// confirmation stays in server/files-deleted-email.mjs. Dates print in Central time, as the portal does.
import {plainDate} from '../assets/blueprint-view.js';
import {line} from './line-sets.mjs';

const DAY=86400000;
const ISO=/^\d{4}-\d{2}-\d{2}[T ][\d:.]+(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
const at=v=>{const s=typeof v==='string'?v.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'):'';if(!ISO.test(s)||!Number.isFinite(Date.parse(s)))throw Error('DELETION_DATE_UNREADABLE');return Date.parse(s);};
const day=ms=>plainDate(new Date(ms).toISOString());

export const DELETION_EMAIL_KINDS=Object.freeze(['files_reminder_daily','intake_autosave_reminder','intake_autosave_deleted']);
export const DELETION_EMAIL_SUBJECTS=Object.freeze({
 files_reminder_daily:'Reminder: save your Blueprint files',
 intake_autosave_reminder:'Your saved intake has not been submitted',
 intake_autosave_deleted:'Your unsubmitted intake answers were deleted'
});

// latestDeliveredAt: the latest delivery (its own 14-day window). lastEditAt: the intake's last saved change.
// link: the private-workspace link the pinned reminder line names (PD66).
export function deletionEmail(kind,{latestDeliveredAt,lastEditAt,deletedAt,link,now=Date.now()}={}){
 if(kind==='files_reminder_daily'){
  const goes=at(latestDeliveredAt)+14*DAY;
  if(goes<=now)throw Error('WINDOW_CLOSED');
  if(typeof link!=='string'||!/^https:\/\//.test(link))throw Error('LINK_MISSING');
  return {subject:DELETION_EMAIL_SUBJECTS[kind],text:['Hello,','',
   line('files_reminder_daily').replace('{date}',day(goes)).replace('{link}',link),
   'After that date, the copy you saved is the only copy we can give you, and we can’t resend it.',
   'We’ll remind you once a day until you download your files.'].join('\n')};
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
