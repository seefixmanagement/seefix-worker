import { randomUUID } from "node:crypto";
import { config } from "../../config.js";
import { query } from "../../database.js";
import { monitoredPass } from "../automation-heartbeat.js";
import { repeat } from "../../repeat.js";

export const name="automation-workflow";
export const isEnabled=()=>config.jobAutomationWorkflow;
// Unique per process; the DB attempt number fences each individual claim.
const owner="automation-worker-"+randomUUID();
export async function callExecutionApi({jobId,owner,attempt,baseUrl=config.automationExecutionApiUrl,key=config.automationExecutionKey,timeoutMs=config.automationExecutionTimeoutMs,fetcher=fetch}){
 const response=await fetcher(baseUrl+"/api/automation/workflow/execute",{
  method:"POST",redirect:"error",headers:{"Content-Type":"application/json","x-seefix-automation-key":key},
  body:JSON.stringify({jobId:String(jobId),owner,attempt}),signal:AbortSignal.timeout(timeoutMs)
 });
 if(!response.ok)throw Error("Execution API returned HTTP "+response.status);
 return (await response.json()).status;
}
export async function runOnce({q=query,log=console,workerId=owner,execute=config.automationExecutionEnabled?callExecutionApi:null}={}){
 const schema=await q(`SELECT to_regprocedure('dbo."AutomationDiscoverWorkflowJobs"()') IS NOT NULL
 AND to_regprocedure('dbo."AutomationClaimWorkflowJob"(text,integer)') IS NOT NULL
 AND to_regprocedure('dbo."AutomationFinishWorkflowJob"(bigint,text,integer,text,text)') IS NOT NULL AS ready`);
 if(!schema.rows[0]?.ready)return {status:"SCHEMA_NOT_READY",discovered:0,processed:0};
 // Missing machine configuration leaves pending work untouched.
 if(!execute)return {status:"WAITING_EXECUTION_CONFIG",discovered:0,processed:0};
 const discovered=Number((await q('SELECT dbo."AutomationDiscoverWorkflowJobs"() AS n')).rows[0]?.n??0);
 const j=(await q('SELECT * FROM dbo."AutomationClaimWorkflowJob"($1,$2)',[workerId,config.automationWorkflowLeaseSeconds])).rows[0];
 if(!j)return {status:"IDLE",discovered,processed:0};
 let result;
 try {
  result=await execute({jobId:String(j.Id),owner:workerId,attempt:j.Attempts});
  if(!["STALE_LEASE","SUPERSEDED","HUMAN_REVIEW_REQUIRED","WAITING_DEPENDENCY","COMPLETED"].includes(result)) throw Error("Unexpected evaluation result");
 } catch(e){
  // A lost connection after commit may mean the result is already durable.
  // The lease fence prevents retry from overwriting that result.
  const retried=await q('SELECT dbo."AutomationFinishWorkflowJob"($1,$2,$3,$4,$5) AS ok',[j.Id,workerId,j.Attempts,"RETRY_SCHEDULED","Workflow evaluation failed; inspect Worker diagnostics."]);
  log.warn?.("[automation-workflow] Evaluation failed",e.code??"ERROR");
  return {status:retried.rows[0]?.ok?"RETRY_SCHEDULED":"STALE_LEASE",discovered,processed:0};
 }
 return {status:result,discovered,processed:result==="STALE_LEASE"?0:1,jobId:String(j.Id)};
}
// Drain a small bounded chain so completed assessment/decision and the
// newly discovered dispatch job need not wait for separate polling intervals.
// Every execution still uses its own lease, fresh candidate and API transaction.
export async function runPass(options={}){
 let total={status:"IDLE",discovered:0,processed:0},started=Date.now();
 for(let i=0;i<3;i++){
  const next=await runOnce(options);
  total={...next,discovered:total.discovered+next.discovered,processed:total.processed+next.processed,jobId:next.jobId??total.jobId};
  if(!["COMPLETED","SUPERSEDED"].includes(next.status)||Date.now()-started>15000)break;
 }
 return total;
}
export function start({q=query,log=console}={}){
 return repeat(name,config.automationWorkflowPollMs,()=>monitoredPass({q,log,owner,lane:"WORKFLOW",pass:()=>runPass({q,log})}),log);
}
