// Telemetry is best-effort; never change a durable job result on heartbeat failure.
export async function monitoredPass({q,log=console,owner,lane,pass,now=Date.now}){
 const started=now();
 let result;
 try{return result=await pass();}
 catch(e){result={status:"ERROR",processed:0};throw e;}
 finally{
  try{
   const ready=await q(`SELECT to_regclass('dbo."AutomationWorkerHeartbeats"') IS NOT NULL AS ready`);
   if(ready.rows[0]?.ready)await q(`INSERT INTO dbo."AutomationWorkerHeartbeats" ("WorkerId","Lane","LastSeenAt","Status","LastJobId","DurationMs","Passes","Processed")
 VALUES ($1,$2,clock_timestamp(),$3,$4,$5,1,$6)
 ON CONFLICT ("WorkerId") DO UPDATE SET "LastSeenAt"=EXCLUDED."LastSeenAt","Status"=EXCLUDED."Status","LastJobId"=EXCLUDED."LastJobId","DurationMs"=EXCLUDED."DurationMs","Passes"=dbo."AutomationWorkerHeartbeats"."Passes"+1,"Processed"=dbo."AutomationWorkerHeartbeats"."Processed"+EXCLUDED."Processed"`,[owner,lane,result?.status??"ERROR",result?.jobId??null,Math.max(0,now()-started),result?.processed??0]);
  }catch(e){log.warn?.("[automation-heartbeat] Telemetry unavailable",e.code??"ERROR");}
 }
}
