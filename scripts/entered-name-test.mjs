// Her ruling 20 Dec 2026: "whatever they enter is the name used for that". The intake's "The name to print on your plan"
// answer is the one name on every cover, file and kit; the checkout company ("TEST" on her test order) never beats it.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {enteredName,coverName,pageOneBusiness} from '../server/assessment-financial.mjs';
const testOrder={v2:{c2:'Cypress Air Comfort'},profile:'Business owner or CEO, plan name Cypress Air Comfort, United States Tennessee.'};
assert.equal(coverName(testOrder,'TEST'),'Cypress Air Comfort','the TEST100 order prints the name she typed, not the checkout company');
assert.equal(pageOneBusiness(testOrder,'TEST').business,'Cypress Air Comfort');
assert.equal(enteredName({v2:{c2:'  Joe\u2019s HVAC  '},business_name:'Old'}),'Joe\u2019s HVAC','the plan-name answer wins, trimmed, as typed');
assert.equal(enteredName({business_name:'Acme Co'}),'Acme Co','older intakes keep their business_name answer');
assert.equal(coverName({},'Checkout Co'),'Checkout Co','no intake name: the checkout company');
assert.equal(coverName({},''),'','no name at all: a household cover says "you"');
const ex=await readFile(new URL('../server/assessment-exports.mjs',import.meta.url),'utf8');
assert.match(ex,/VOLUME_FILES\[volume\]\.replace\(\/\\\.pdf\$\/,'-'\+companySlug\(preparedFor\)/,'the two PDFs carry the same name as the kit, tracker and slides');
console.log('entered-name-test: PASS');
