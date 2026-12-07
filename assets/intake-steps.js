import {questions,modules,intakeQuestions,optionalIntakeQuestions,hasScope,hasBuyer,usesBusinessFinancialModel} from './assessment-questions.js';
import {financialFields,scopedFinancialFields} from './assessment-financial.js';

const STEP2_KEYS=new Set(questions.slice(0,9).map(([k])=>k));
const STEP3_CORE_KEYS=new Set(questions.slice(9).map(([k])=>k));
const STEP1_META_KEYS=new Set(['automation_scope','buyer_family']);

export function isAnswered(answers,key){
 const a=answers||{};
 if(key==='tracks'){
  return Array.isArray(a.tracks)&&a.tracks.length>0&&a.tracks.every(t=>Object.hasOwn(modules,t));
 }
 if(key==='automation_scope')return hasScope(a);
 if(key==='buyer_family')return hasBuyer(a);
 return typeof a[key]==='string'&&a[key].trim().length>=3;
}

export function buildIntakeSteps(answers={}){
 const a=answers||{};
 const required=intakeQuestions(a);
 const optional=optionalIntakeQuestions(a);

 const step2Questions=[];
 const step3Questions=[];
 for(const pair of required){
  const [key]=pair;
  if(STEP1_META_KEYS.has(key))continue;
  if(STEP2_KEYS.has(key))step2Questions.push(pair);
  else step3Questions.push(pair);
 }

 const step4Questions=[];
 let customerNotesPair=null;
 for(const pair of optional){
  if(pair[0]==='customer_notes')customerNotesPair=pair;
  else step4Questions.push(pair);
 }

 const activeFinancial=[
  ...(usesBusinessFinancialModel(a)?financialFields:[]),
  ...scopedFinancialFields(a)
 ];

 return [
  {
   id:'scope',
   number:1,
   title:'Scope, Role & Areas of Interest',
   shortTitle:'Scope & Role',
   description:'Choose the scope of your Blueprint, your role, and the areas you want to focus on.',
   hasScope:true,
   hasTracks:true,
   questions:[],
   requiredKeys:['automation_scope','buyer_family','tracks']
  },
  {
   id:'business',
   number:2,
   title:'Your Business, Tools & Bottlenecks',
   shortTitle:'Business & Tools',
   description:'Walk us through your role, goals, current tools, data locations, friction points, and budget.',
   questions:step2Questions,
   requiredKeys:step2Questions.map(([k])=>k)
  },
  {
   id:'workflows',
   number:3,
   title:'Workflows, Team, Security & Ownership',
   shortTitle:'Workflows & Team',
   description:'Detail your top recurring workflows, approvals, economics, constraints, and scope-specific priorities.',
   questions:step3Questions,
   requiredKeys:step3Questions.map(([k])=>k)
  },
  {
   id:'customization',
   number:4,
   title:'Optional Customization & Priorities',
   shortTitle:'Customization',
   description:'Optional context about desired interfaces, integrations, preferences, and anything else we should know.',
   questions:step4Questions,
   customerNotes:customerNotesPair,
   hasCustomerNotes:true,
   requiredKeys:[]
  },
  {
   id:'numbers',
   number:5,
   title:'Optional Numbers, Review & Submit',
   shortTitle:'Review & Submit',
   description:'Optionally enter rough time and cost estimates, confirm AI processing consent, and submit for review.',
   questions:[],
   financialFields:activeFinancial,
   hasFinancial:true,
   hasConsent:true,
   requiredKeys:[]
  }
 ];
}

export function intakeProgress(answers={}){
 const steps=buildIntakeSteps(answers);
 let totalRequired=0;
 let answeredRequired=0;
 const perStep=steps.map(step=>{
  const total=step.requiredKeys.length;
  const answered=step.requiredKeys.filter(k=>isAnswered(answers,k)).length;
  totalRequired+=total;
  answeredRequired+=answered;
  return {
   id:step.id,
   number:step.number,
   total,
   answered,
   complete:total>0?answered===total:false
  };
 });
 const percent=totalRequired>0?Math.round((answeredRequired/totalRequired)*100):0;
 return {totalRequired,answeredRequired,percent,perStep,steps};
}

export function findStepIndexForKey(steps,key){
 if(key==='tracks'||key==='automation_scope'||key==='buyer_family')return 0;
 if(key==='customer_notes')return 3;
 for(let i=0;i<steps.length;i++){
  if(steps[i].questions.some(([k])=>k===key))return i;
  if(steps[i].financialFields?.some(f=>f.key===key))return i;
 }
 return 0;
}

export const STEP_CORE_SPLIT=Object.freeze({
 step2:Object.freeze([...STEP2_KEYS]),
 step3Core:Object.freeze([...STEP3_CORE_KEYS])
});
