import test from "node:test";
import assert from "node:assert/strict";
import {runOnce,callExecutionApi} from "../src/jobs/automation-workflow/index.js";

const fixture={Id:"42",Attempts:2};
const make=({ready=true,job=fixture,result="HUMAN_REVIEW_REQUIRED",failure=false,finish=true}={})=>{
 const calls=[];
 const q=async(sql,args=[])=>{
  calls.push({sql,args});
  if(sql.includes("to_regprocedure"))return {rows:[{ready}]};
  if(sql.includes("AutomationDiscoverWorkflowJobs"))return {rows:[{n:1}]};
  if(sql.includes("AutomationClaimWorkflowJob"))return {rows:job?[job]:[]};
  if(sql.includes("AutomationFinishWorkflowJob"))return {rows:[{ok:finish}]};
  throw Error("Unexpected query");
 };
 const execute=async x=>{calls.push({sql:"protected executor",args:[x.jobId,x.owner,x.attempt]});if(failure)throw Error("fixture failure");return result;};
 return {q,calls,execute};
};
test("schema missing is a no-op",async()=>{const {q,calls,execute}=make({ready:false});assert.equal((await runOnce({q,execute})).status,"SCHEMA_NOT_READY");assert.equal(calls.length,1);});
test("idle discovery never invokes evaluator",async()=>{const {q,calls,execute}=make({job:null});assert.equal((await runOnce({q,execute})).status,"IDLE");assert.equal(calls.length,3);});
test("one claimed job uses its exact lease owner and attempt",async()=>{const {q,calls,execute}=make();const r=await runOnce({q,execute,workerId:"fixture"});assert.equal(r.processed,1);assert.deepEqual(calls[3].args,["42","fixture",2]);assert.equal(calls.length,4);});
test("expired claim does not finish",async()=>{const {q,calls,execute}=make({result:"STALE_LEASE"});assert.equal((await runOnce({q,execute})).processed,0);assert.equal(calls.length,4);});
test("failure retries with same fence",async()=>{const {q,calls,execute}=make({failure:true});const r=await runOnce({q,execute,workerId:"fixture",log:{}});assert.equal(r.status,"RETRY_SCHEDULED");assert.deepEqual(calls[4].args.slice(0,4),["42","fixture",2,"RETRY_SCHEDULED"]);});
test("ambiguous commit cannot overwrite completed result",async()=>{const {q,execute}=make({failure:true,finish:false});assert.equal((await runOnce({q,execute,log:{}})).status,"STALE_LEASE");});

test("protected executor receives only the claimed lease",async()=>{const {q,calls,execute}=make();const r=await runOnce({q,workerId:"fixture",execute:async x=>{assert.deepEqual(x,{jobId:"42",owner:"fixture",attempt:2});return "COMPLETED";}});assert.equal(r.status,"COMPLETED");assert.equal(calls.length,3);});
test("machine execution does not follow redirects or send worker facts",async()=>{const result=await callExecutionApi({jobId:"42",owner:"fixture",attempt:2,baseUrl:"https://api.example.invalid",key:"fixture-secret",timeoutMs:1000,fetcher:async(url,options)=>{assert.equal(url,"https://api.example.invalid/api/automation/workflow/execute");assert.equal(options.redirect,"error");assert.equal(options.headers["x-seefix-automation-key"],"fixture-secret");assert.deepEqual(JSON.parse(options.body),{jobId:"42",owner:"fixture",attempt:2});return {ok:true,json:async()=>({status:"COMPLETED"})};}});assert.equal(result,"COMPLETED");});
test("API failure is fenced retry, never shadow fallback",async()=>{const {q,calls,execute}=make();const r=await runOnce({q,workerId:"fixture",execute:async()=>{throw Error("failed");},log:{}});assert.equal(r.status,"RETRY_SCHEDULED");assert.ok(!calls.some(c=>c.sql.startsWith('SELECT dbo."AutomationEvaluateWorkflowJob"')));});

test("unconfigured execution never claims or consumes jobs through legacy policy",async()=>{const {q,calls}=make();assert.equal((await runOnce({q,execute:null})).status,"WAITING_EXECUTION_CONFIG");assert.equal(calls.length,1);});
