import { randomUUID } from "node:crypto";
import { config } from "../../config.js";
import { query } from "../../database.js";
import { repeat } from "../../repeat.js";
import { monitoredPass } from "../automation-heartbeat.js";
export const name="safety-triage";
export const isEnabled=()=>config.jobSafetyTriage;
const owner="safety-triage-"+randomUUID();
export async function callSafetyApi({baseUrl=config.automationExecutionApiUrl,key=config.automationExecutionKey,timeoutMs=config.automationExecutionTimeoutMs,fetcher=fetch}={}){
 const response=await fetcher(baseUrl+"/api/automation/workflow/safety",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json","x-seefix-automation-key":key},body:"{}",signal:AbortSignal.timeout(timeoutMs)});
 if(!response.ok)throw Error("Safety API returned HTTP "+response.status);
 const result=await response.json();
 if(!["IDLE","COMPLETED","SCHEMA_NOT_READY"].includes(result.status))throw Error("Unexpected safety result");
 return {status:result.status,processed:result.status==="COMPLETED"?1:0};
}
export async function runOnce({q=query,log=console,execute=callSafetyApi}={}){
 return monitoredPass({q,log,owner,lane:"SAFETY",pass:execute});
}
export function start({q=query,log=console}={}){
 return repeat(name,config.safetyTriagePollMs,()=>runOnce({q,log}),log);
}
