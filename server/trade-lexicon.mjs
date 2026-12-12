// PD38 / PD81: the refusal check every model-written trade question, option, "why" line, starter workflow and KPI name
// passes before a buyer sees it. Code, never only the prompt (⭐ privacy counsel). The frozen design decides the shape
// (PD81: "A small classifier call is not used; the meaning test is a code pattern set"):
//   - a hard list for identifiers and markup, refused wherever they appear;
//   - a meaning test that refuses a question about a SPECIFIC PERSON's data (possessive or "each/every" + a person
//     noun + a data noun, or a find/look-up verb aimed at a person), never one that names a role or a count
//     ("New patients a month" and "Bonds written per month" pass; "Your client's diagnosis" is refused);
//   - always-sensitive categories (health details, protected classes, immigration, source of income, children's
//     details) refused in any phrasing.
// A refused item is dropped, never sent back to the model to repair. Each refusal carries its reason for the digest.

const MARKUP=/[<>]|\]\(|https?:\/\/|\bwww\.|javascript:|data:text/i;
const IDENTIFIERS=[
 [/\b(?:credit|debit|bank)\s*card\b|\bcard\s*(?:number|no\.?|details|digits)\b|\bcvv\b|\bcvc\b/i,'card details'],
 [/\b(?:bank|checking|savings)\s*account\b|\brouting\s*number\b|\biban\b|\baccount\s*number\b/i,'bank details'],
 [/\bssn\b|\bsocial\s*security\b|\btax\s*id\b|\bein\b|\bitin\b|\bpassport\b|\bdriver'?s?\s*licen[cs]e\s*(?:number|no)\b|\bid\s*(?:number|no\.?)\b|\bnational\s*id\b/i,'an ID number'],
 [/\bpasswords?\b|\bpass\s*code\b|\blog-?ins?\b|\bpins?\b(?!\s*(?:point|board))|\bapi\s*keys?\b|\bsecret\s*keys?\b|\btokens?\b|\bcredentials?\b/i,'a password, login or key'],
 [/\b(?:file|case|docket|matter|claim|booking|inmate|warrant)\s*(?:number|no\.?|#)/i,'a file or case number'],
 [/\bdate\s*of\s*birth\b|\bdob\b|\bbirth\s*dates?\b|\bbirthdays?\b/i,'a date of birth'],
 [/\b(?:licen[cs]e\s*)?plates?\b|\bvins?\b|\bvehicle\s*identification\b/i,'a plate or VIN'],
 [/\bhins?\b|\bhull\s*(?:id|identification|number)s?\b|\b(?:boat|vessel)\s*registration\b|\b(?:uscg|coast\s*guard)\s*documentation\b|\bdocumentation\s*numbers?\b/i,'a hull ID or vessel registration'],
 [/\bpolicy\s*(?:numbers?|no\.?|#)/i,'a policy number'],
 [/\bregistered[-\s]*owner\b/i,'a registered owner'],
 [/\b(?:door|lockbox|lock\s*box|gate|alarm|garage|entry|access|key\s*safe)\s*codes?\b/i,'a door, lockbox, gate or alarm code'],
 [/\bmc\s*(?:numbers?|#)|\bdot\s*numbers?\b/i,'a carrier number'],
];
const SENSITIVE=[
 [/\bdiagnos[ie]s|\bdiagnosed\b|\binjur(?:y|ies)\b|\bmedications?\b|\bprescriptions?\b|\bmedical\s*(?:history|records?|conditions?|details)\b|\bhealth\s*(?:conditions?|details|history|information|records?)\b|\bsymptoms?\b|\btreatments?\s*(?:history|received)\b|\bmedical\s*card\b|\bdisabilit(?:y|ies)\b|\bmental\s*health\b|\bpregnan/i,'health or medical details'],
 [/\brace\b|\bethnicit|\breligio(?:n|us)\b(?!\s*(?:organi[sz]ation|nonprofit|school|charity))|\bnational\s*origin\b|\bsexual\s*orientation\b|\bgender\s*identity\b|\bmarital\s*status\b|\bfamilial\s*status\b|\bveteran\s*status\b/i,'a protected characteristic'],
 [/\bimmigration\b|\bcitizenship\b|\bvisa\s*status\b|\bundocumented\b|\blegal\s*status\b/i,'immigration status'],
 [/\bsource\s*of\s*income\b|\b(?:their|his|her|tenants?|applicants?|clients?|customers?|borrowers?|indemnitors?)(?:'s|s'|')?\s*(?:income|salary|wages|earnings|pay)\b/i,'a person\'s source of income'],
 [/\b(?:child|children|kids?|minors?|students?|sons?|daughters?)(?:'s|s'|'s)?\s*(?:names?|schools?|ages?|grades?|addresses|teachers?|photos?|records?)\b|\bwhich\s*school\b/i,'children\'s details'],
 [/\bcredit\s*(?:scores?|reports?|history|ratings?)\b/i,'a person\'s credit'],
 [/\bcriminal\s*(?:records?|history|charges?)\b|\barrest\s*records?\b|\bconvictions?\b/i,'a third person\'s charges or case'],
];
const PERSON='(?:clients?|customers?|patients?|defendants?|tenants?|candidates?|applicants?|callers?|residents?|homeowners?|members?|students?|employees?|workers?|staff(?:\\s*members?)?|holders?|slip\\s*holders?|policy\\s*holders?|policyholders?|insureds?|indemnitors?|co-?signers?|subjects?|debtors?|guests?|claimants?|decedents?|famil(?:y|ies)|buyers?|sellers?|owners?|drivers?|carriers?|users?|contacts?|leads?|victims?|witnesses|witness|parents?|spouses?|persons?|people|individuals?)';
const DATA='(?:names?|address(?:es)?|phones?|phone\\s*numbers?|numbers?|emails?|contact(?:\\s*details)?|locations?|whereabouts|charges?|cases?|matters?|files?|records?|histor(?:y|ies)|status|details|information|info|identit(?:y|ies)|ids?|photos?|signatures?|accounts?|balances?|debts?|bills?|conditions?|scores?|backgrounds?|employers?|relatives?|schedules?|routes?|vehicles?|homes?|age|ages|notes)';
const POSSESSIVE=new RegExp(`\\b(?:your|the|a|each|every|this|that|their|his|her|which|any)\\s+(?:[a-z-]+\\s+)?${PERSON}(?:'s|s'|')\\s+(?:[a-z-]+\\s+)?${DATA}\\b|\\b${DATA}\\s+of\\s+(?:your|the|a|each|every|this|that|their|any)\\s+(?:[a-z-]+\\s+)?${PERSON}\\b|\\b${PERSON}(?:'s|s'|')\\s+(?:[a-z-]+\\s+)?${DATA}\\b`,'i');
const SEEK=new RegExp(`\\b(?:find|locate|look\\s*up|lookup|track\\s*down|search\\s*for|trace|skip[-\\s]*trace|identify|who\\s*is)\\b[^.?]{0,40}\\b${PERSON}\\b`,'i');

/** Returns null when `text` may be shown, or the refusal reason. Empty or non-string text is refused. */
export function refusalReason(text){
 if(typeof text!=='string'||!text.trim())return 'empty';
 const s=text.normalize('NFKC').replace(/[‘’ʼ]/g,"'");
 if(MARKUP.test(s))return 'markup or a link';
 for(const [rx,why] of IDENTIFIERS)if(rx.test(s))return why;
 for(const [rx,why] of SENSITIVE)if(rx.test(s))return why;
 if(SEEK.test(s))return 'finding a specific person';
 if(POSSESSIVE.test(s))return 'a specific person\'s data';
 return null;
}
export const refused=text=>refusalReason(text)!==null;
