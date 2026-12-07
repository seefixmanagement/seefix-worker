# S08 worker execution

The workflow job uses only the authenticated execution API with the exact claimed lease. When machine execution is unconfigured, it does not claim work or invoke the old SQL policy evaluator. Retry fencing, discovery, safety and realtime outbox remain unchanged. Historical shadow job remains compatibility code for S10; do not enable alongside workflow. Deployment is S11.
