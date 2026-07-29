/** Ensures AI-proposed clinic IDs are verified before they can become operational workflow facts. */
import assert from "node:assert/strict";
import { validateOperationalReferences } from "./ai.orchestrator.js";

assert.deepEqual(await validateOperationalReferences({ branchId: "branch-achrafieh" }), { ok: true });
assert.deepEqual(await validateOperationalReferences({ branchId: "achrafieh" }), { ok: false, field: "branchId" });
assert.deepEqual(await validateOperationalReferences({ branchId: "branch-does-not-exist" }), { ok: false, field: "branchId" });
assert.deepEqual(await validateOperationalReferences({ serviceId: "service-professional-cleaning", doctorId: "doctor-maya-khoury" }), { ok: true });
assert.deepEqual(await validateOperationalReferences({ serviceId: "not-a-service" }), { ok: false, field: "serviceId" });

console.log("Operational clinic-reference validation tests passed.");
