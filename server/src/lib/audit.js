import { run } from "../db/index.js";

/** Records a sensitive action (grades, payments, accounts, decisions) in the audit trail. */
export async function audit(req, action, target, details = null) {
  await run(
    "INSERT INTO audit_log (user_id, action, target, details) VALUES (?, ?, ?, ?)",
    req.user?.id ?? null, action, target == null ? null : String(target), details ? JSON.stringify(details) : null,
  );
}
