import { config } from "../../config.js";
import { query } from "../../database.js";
import { repeat } from "../../repeat.js";

export const name = "automation-shadow";
export const isEnabled = () => config.jobAutomationShadow;

// This job only writes draft-policy observation records. It cannot assign,
// route, close, start, or otherwise mutate any maintenance business record.
export async function runOnce({ q = query, log = console } = {}) {
  const ready = await q(`SELECT to_regprocedure('dbo."AutomationRunShadowOnce"()') IS NOT NULL AS ready`);
  if (!ready.rows[0]?.ready) return { status: "SCHEMA_NOT_READY", evaluated: 0 };
  const result = await q('SELECT "dbo"."AutomationRunShadowOnce"() AS evaluated');
  const evaluated = Number(result.rows[0]?.evaluated ?? 0);
  if (evaluated > 0) log.log?.("[automation-shadow] Recorded draft policy evaluation; no business action executed.");
  return { status: "SHADOW", evaluated };
}

export function start({ q = query, log = console } = {}) {
  return repeat(name, config.automationShadowPollMs, () => runOnce({ q, log }), log);
}
