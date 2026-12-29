// The US state a buyer is in, from the intake's structured region and country. A leaf module (no imports), so any
// renderer can ask without an import cycle.
export const US_STATES=Object.freeze('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR'.split(' '));
const STATE_NAMES=Object.freeze({alabama:'AL',alaska:'AK',arizona:'AZ',arkansas:'AR',california:'CA',colorado:'CO',connecticut:'CT',delaware:'DE','district of columbia':'DC',florida:'FL',georgia:'GA',hawaii:'HI',idaho:'ID',illinois:'IL',indiana:'IN',iowa:'IA',kansas:'KS',kentucky:'KY',louisiana:'LA',maine:'ME',maryland:'MD',massachusetts:'MA',michigan:'MI',minnesota:'MN',mississippi:'MS',missouri:'MO',montana:'MT',nebraska:'NE',nevada:'NV','new hampshire':'NH','new jersey':'NJ','new mexico':'NM','new york':'NY','north carolina':'NC','north dakota':'ND',ohio:'OH',oklahoma:'OK',oregon:'OR',pennsylvania:'PA','rhode island':'RI','south carolina':'SC','south dakota':'SD',tennessee:'TN',texas:'TX',utah:'UT',vermont:'VT',virginia:'VA',washington:'WA','west virginia':'WV',wisconsin:'WI',wyoming:'WY'});
/** A US state code from the buyer's state line (a code or the full name); anything else is null, so no buyer text is sent. */
export function stateCode(region,country='US'){
 if(country&&country!=='US'||typeof region!=='string')return null;
 const s=region.normalize('NFKC').replace(/\./g,'').replace(/\s+/g,' ').trim();
 if(US_STATES.includes(s.toUpperCase())&&s.length===2)return s.toUpperCase();
 const code=STATE_NAMES[s.toLowerCase()];return code&&US_STATES.includes(code)?code:null;
}
/** The buyer's US state code, 'OUTSIDE_US' for a buyer in another country, null when the answers do not say. */
export function buyerState(answers){const v=answers?.v2||{};return v.c3_country&&v.c3_country!=='US'?'OUTSIDE_US':stateCode(v.c3_region,'US');}
