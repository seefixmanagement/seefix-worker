import { randomUUID } from "node:crypto";
import { config } from "../../config.js";
import { query } from "../../database.js";
import { repeat } from "../../repeat.js";
import { monitoredPass } from "../v3-heartbeat.js";
export const name="v3-safety";
export const isEnabled=()=>config.jobV3Safety;
const owner="v3-safety-"+randomUUID();
export async function callSafetyApi({baseUrl=config.v3ExecutionApiUrl,key=config.v3ExecutionKey,timeoutMs=config.v3ExecutionTimeoutMs,fetcher=fetch}={}){
 const response=await fetcher(baseUrl+"/api/v3/workflow/safety",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json","x-seefix-v3-key":key},body:"{}",signal:AbortSignal.timeout(timeoutMs)});
 if(!response.ok)throw Error("Safety API returned HTTP "+response.status);
 const result=await response.json();
 if(!["IDLE","COMPLETED","SCHEMA_NOT_READY"].includes(result.status))throw Error("Unexpected safety result");
 return {status:result.status,processed:result.status==="COMPLETED"?1:0};
}
export async function runOnce({q=query,log=console,execute=callSafetyApi}={}){
 return monitoredPass({q,log,owner,lane:"SAFETY",pass:execute});
}
export function start({q=query,log=console}={}){
 return repeat(name,config.v3SafetyPollMs,()=>runOnce({q,log}),log);
}
