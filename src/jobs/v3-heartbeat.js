// Telemetry is best-effort; never change a durable job result on heartbeat failure.
export async function monitoredPass({q,log=console,owner,lane,pass,now=Date.now}){
 const started=now();
 let result;
 try{return result=await pass();}
 catch(e){result={status:"ERROR",processed:0};throw e;}
 finally{
  try{
   const ready=await q(`SELECT to_regclass('dbo."V3WorkerHeartbeats"') IS NOT NULL AS ready`);
   if(ready.rows[0]?.ready)await q(`INSERT INTO dbo."V3WorkerHeartbeats" ("WorkerId","Lane","LastSeenAt","Status","LastJobId","DurationMs","Passes","Processed")
 VALUES ($1,$2,clock_timestamp(),$3,$4,$5,1,$6)
 ON CONFLICT ("WorkerId","Lane") DO UPDATE SET "LastSeenAt"=EXCLUDED."LastSeenAt","Status"=EXCLUDED."Status","LastJobId"=EXCLUDED."LastJobId","DurationMs"=EXCLUDED."DurationMs","Passes"=dbo."V3WorkerHeartbeats"."Passes"+1,"Processed"=dbo."V3WorkerHeartbeats"."Processed"+EXCLUDED."Processed"`,[owner,lane,result?.status??"ERROR",result?.jobId??null,Math.max(0,now()-started),result?.processed??0]);
  }catch(e){log.warn?.("[v3-heartbeat] Telemetry unavailable",e.code??"ERROR");}
 }
}
