import test from "node:test";
import assert from "node:assert/strict";
import { monitoredPass } from "../src/jobs/automation-heartbeat.js";
import { callSafetyApi } from "../src/jobs/safety-triage/index.js";
test("heartbeat records completed pass, lane and duration",async()=>{
 const calls=[];let t=10;
 const result=await monitoredPass({q:async(sql,args)=>{calls.push({sql,args});return {rows:[{ready:true}]}},owner:"fixture",lane:"WORKFLOW",pass:async()=>({status:"COMPLETED",processed:1,jobId:"7"}),now:()=>t++});
 assert.equal(result.status,"COMPLETED");assert.deepEqual(calls[1].args,["fixture","WORKFLOW","COMPLETED","7",1,1]);
});
test("missing telemetry schema cannot break work",async()=>assert.equal((await monitoredPass({q:async()=>({rows:[{ready:false}]}),owner:"fixture",lane:"SAFETY",pass:async()=>({status:"IDLE"})})).status,"IDLE"));
test("telemetry error cannot overwrite successful work",async()=>assert.equal((await monitoredPass({q:async()=>{throw Error("offline")},log:{},owner:"fixture",lane:"SAFETY",pass:async()=>({status:"IDLE"})})).status,"IDLE"));
test("safety call is separate and uses machine key without redirect",async()=>{
 const r=await callSafetyApi({baseUrl:"https://fixture.invalid",key:"fixture",fetcher:async(url,o)=>{assert.equal(url,"https://fixture.invalid/api/automation/workflow/safety");assert.equal(o.redirect,"error");assert.equal(o.headers["x-seefix-automation-key"],"fixture");return {ok:true,json:async()=>({status:"COMPLETED"})}}});
 assert.deepEqual(r,{status:"COMPLETED",processed:1});
});
