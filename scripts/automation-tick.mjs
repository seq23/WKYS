// Invoke from an approved scheduler. No contact data or secrets in stdout.
import {executeLanes} from '../scheduler/worker.mjs';
try{const result=await executeLanes(process.env);console.log(JSON.stringify(result));if(result.failed)process.exitCode=1;}catch{console.error('AUTOMATION_TICK_FAILED');process.exitCode=1;}
