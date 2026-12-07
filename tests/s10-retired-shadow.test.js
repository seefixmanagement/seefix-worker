import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {config,validateConfig} from "../src/config.js";
test("S10 starts one workflow engine; retired shadow settings cannot enable work",async()=>{
 const source=await readFile(new URL("../src/index.js",import.meta.url),"utf8");
 assert.doesNotMatch(source,/automation-shadow|automationShadow/);
 assert.match(source,/automationWorkflow/);assert.match(source,/safetyTriage/);assert.match(source,/realtimeDispatch/);
 assert.equal(Object.hasOwn(config,"jobAutomationShadow"),false);
 const c={...config,jobRealtimeDispatch:false,jobAgentRetry:false,jobUploadCleanup:false,jobCacheChangeHints:false,jobReminders:false,jobAutomationWorkflow:false,jobSafetyTriage:false,automationExecutionEnabled:false,jobAutomationShadow:true};
 assert.throws(()=>validateConfig(c),/No job is enabled/);
});
