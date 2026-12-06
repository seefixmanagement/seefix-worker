import test from "node:test";
import assert from "node:assert/strict";
import { runOnce } from "../src/jobs/automation-shadow/index.js";

test("missing migration returns schema not ready without executing SQL function", async () => {
  const calls = [];
  const r = await runOnce({ q: async (sql) => { calls.push(sql); return { rows: [{ ready: false }] }; } });
  assert.deepEqual(r, { status: "SCHEMA_NOT_READY", evaluated: 0 });
  assert.equal(calls.length, 1);
});
test("one pass executes exactly one shadow evaluation", async () => {
  const calls = [];
  const r = await runOnce({ q: async (sql) => {
    calls.push(sql);
    return { rows: [calls.length === 1 ? { ready: true } : { evaluated: 1 }] };
  }, log: {} });
  assert.deepEqual(r, { status: "SHADOW", evaluated: 1 });
  assert.equal(calls.length, 2);
  assert.match(calls[1], /AutomationRunShadowOnce/);
  assert.ok(calls.every(s => /^SELECT /i.test(s)));
});
test("transient database errors remain visible to existing repeat retry loop", async () => {
  await assert.rejects(runOnce({ q: async () => { throw new Error("database unavailable"); } }), /database unavailable/);
});
