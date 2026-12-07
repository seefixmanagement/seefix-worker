# S10 Worker setup

Only `JOB_AUTOMATION_WORKFLOW` runs maintenance decisions through the protected API. Keep `JOB_SAFETY_TRIAGE` and `JOB_REALTIME_DISPATCH` independent. Old shadow job source and tests are retained in Git history at 91d98eb; old environment variables are ignored and should be removed at S11. Existing local `.env` is not changed by this commit. The protected execution key, timeout and lease settings remain mandatory. The database shadow history is preserved.
