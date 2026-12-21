// The industry packs (design v7 A1, B1-B18, G2.3/G2.3a, V18): one data file per industry in data/packs/, read here.
// A pack is data, never code. Its pinned words are not in the pack: a pack names line-set ids (server/line-sets.mjs).
// safety_critical (which carries the R5 lines) comes only from a pack (PD59): home services and property management.
import accounting from '../data/packs/accounting.json' with {type:'json'};
import bail_bonds from '../data/packs/bail_bonds.json' with {type:'json'};
import construction from '../data/packs/construction.json' with {type:'json'};
import distribution from '../data/packs/distribution.json' with {type:'json'};
import freight from '../data/packs/freight.json' with {type:'json'};
import health_practice from '../data/packs/health_practice.json' with {type:'json'};
import home_services from '../data/packs/home_services.json' with {type:'json'};
import household from '../data/packs/household.json' with {type:'json'};
import insurance from '../data/packs/insurance.json' with {type:'json'};
import law_other from '../data/packs/law_other.json' with {type:'json'};
import law_pi from '../data/packs/law_pi.json' with {type:'json'};
import manufacturing from '../data/packs/manufacturing.json' with {type:'json'};
import msp from '../data/packs/msp.json' with {type:'json'};
import other from '../data/packs/other.json' with {type:'json'};
import pe_overlay from '../data/packs/pe_overlay.json' with {type:'json'};
import pro_services from '../data/packs/pro_services.json' with {type:'json'};
import property_mgmt from '../data/packs/property_mgmt.json' with {type:'json'};
import staffing from '../data/packs/staffing.json' with {type:'json'};
import wealth from '../data/packs/wealth.json' with {type:'json'};
import shared from '../data/packs/_shared.json' with {type:'json'};

const deepFreeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);for(const v of Object.values(o))deepFreeze(v);}return o;};
export const PACKS=deepFreeze({accounting,bail_bonds,construction,distribution,freight,health_practice,home_services,household,insurance,law_other,law_pi,manufacturing,msp,other,pe_overlay,pro_services,property_mgmt,staffing,wealth});
// A2 regulated-decision patterns (plus V3 clinical_decision). Code switches them on, never off.
export const REGULATED_PATTERNS=Object.freeze(['carrier_approval','candidate_decision','tenant_decision','credit_decision','pricing','coverage_advice','legal_advice','citation','deadline_of_record','money_held_for_others','safety_document','machine_or_program','controlled_document','certified_figure','financial_schedule','claim_coding','insurance_claim_advocacy','investment_advice','clinical_decision']);
export const SHARED_EXPERTS=deepFreeze({...shared.expert_table_shared});
export const PACK_IDS=Object.freeze(Object.keys(PACKS));
// The intake's industry options (V18): every pack except the PE overlay, which layers on the portco's own pack (B14).
export const INDUSTRY_PACK_IDS=Object.freeze(PACK_IDS.filter(id=>!PACKS[id].overlay&&PACKS[id].lane!=='personal'));
export const SAFETY_CRITICAL_PACKS=Object.freeze(PACK_IDS.filter(id=>PACKS[id].safety_critical===true));
// An unknown or missing industry id reads the Other pack (B15); PE reads the portco's pack (B14), never an industry.
export function getPack(id){return INDUSTRY_PACK_IDS.includes(id)?PACKS[id]:PACKS.other;}
// Lanes stay apart (Part E9, V18): each venture reads its own industry pack, never a merged one; the personal lane
// reads the household pack, which carries no business pricing and no business line sets.
export function lanePacks({industries=[],personal=false}={}){
 const business=[...new Set((Array.isArray(industries)?industries:[]).map(id=>getPack(id).id))].map(id=>PACKS[id]);
 return {business,personal:personal?PACKS.household:null};
}
// The industry noun in a role (PD2): from the pack, never the buyer's raw typed line; fallback "small business".
const NOUN=Object.freeze({home_services:'home services',property_mgmt:'property management',insurance:'insurance agency',wealth:'wealth management',accounting:'accounting',law_pi:'personal injury law',law_other:'law firm',msp:'MSP',manufacturing:'manufacturing',construction:'construction',distribution:'distribution',freight:'freight brokerage',staffing:'staffing',other:'small business',pro_services:'professional services',bail_bonds:'bail bond',health_practice:'health practice'});
export const industryNoun=id=>NOUN[id]||'small business';
// Roles naming a licensed profession print "(process only)" (PD2), added here, never by the model.
const LICENSED=/\b(?:attorney|lawyer|CPA|CCO|underwriter|adviser|advisor|clinician)\b/i;
// The named expert for a workflow kind (G2.3a, R4c): the pack's own table first, then the shared kinds. Code fills
// {size band}, {industry} and the pack's own slots from the values given; an unfilled slot is dropped, never invented.
export function expertRole(packId,kind,fill={}){
 const pack=Object.hasOwn(PACKS,packId)?PACKS[packId]:PACKS.other,raw=(Object.hasOwn(pack.expert_table,kind)?pack.expert_table[kind]:SHARED_EXPERTS[kind])||null;
 if(!raw)return null;
 // Slot values are code-made bands ("100–500 person", "200–500"): short, plain words only; anything else is dropped.
 // {industry} always comes from the pack, so a buyer's typed line can never reach a role (PD2).
 const safe=v=>typeof v==='string'&&v.trim().length<=40&&/^[\p{L}\p{N} ,.+/&–-]+$/u.test(v.trim());
 const vals={...Object.fromEntries(Object.entries(fill&&typeof fill==='object'?fill:{}).filter(([,v])=>safe(v))),industry:pack.id==='other'?'':industryNoun(pack.id)};
 // An unpacked trade has no industry word: its experts read "a veteran operations controller", never "for small businesses"
 // (AI-leader paid run c222a69, 20 Dec 2026: a regional health system's cards said "fractional CFO for small businesses").
 let role=raw.replace(/\{([^}]+)\}/g,(_,k)=>typeof vals[k]==='string'&&vals[k].trim()?vals[k].trim():'').replace(/\s*\(process only\)/i,'').replace(/\(\s*\)/g,'').replace(/\s{2,}/g,' ').replace(/\bbusiness businesses\b/g,'businesses').trim();
 role=role.replace(/\s+(?:for|in)\s*$/i,'').replace(/\bfor\s+businesses\b/,'for businesses').replace(/^(?:an?|the)\s+/i,'').replace(/^veteran\s+/i,'');
 if(fill&&fill.inside===true)role=role.replace(/^fractional\s+/i,'').replace(/\s+for\s+businesses$/i,''); // a team inside a company has its own finance staff
 return {role,process_only:LICENSED.test(raw)};
}
