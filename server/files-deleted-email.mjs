// The "your files were deleted" email (PD65 step 3 / PD66: the final deleted email always goes). One wording for both
// deletion paths, built from the sentence the portal shows (assets/blueprint-view.js filesDeletedNotice), so the email
// and the portal never disagree. No Blueprint or answer text, no attachment, nothing about how a Blueprint is made.
// Sent by the lifecycle sender after the 14-day job (server/launch.mjs, kind files_deleted) and by the founder's
// on-request delete (server/privacy-controls.mjs). A missing or unreadable deletion date sends nothing.
import {filesDeletedNotice} from '../assets/blueprint-view.js';

const ISO=/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
export const FILES_DELETED_SUBJECT='Your Blueprint files have been deleted';

export function filesDeletedEmail({deletedAt,requested=false,name}={}){
 const at=typeof deletedAt==='string'?deletedAt.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'):'';
 if(!ISO.test(at)||!Number.isFinite(Date.parse(at)))throw Error('DELETION_DATE_UNREADABLE');
 const notice=filesDeletedNotice(new Date(at).toISOString());
 const greeting=typeof name==='string'&&name.trim()?`Hi ${name.trim()},`:'Hello,';
 const lead=requested===true?'As you asked, we deleted your Blueprint files before the end of your download window.':'Your 14-day download window has closed.';
 return {subject:FILES_DELETED_SUBJECT,text:[greeting,'',lead,notice.deleted,'We can’t resend or revise them, because we no longer have them.','',notice.kept,'How we handle data: https://wekeepyouspry.com/privacy'].join('\n')};
}
