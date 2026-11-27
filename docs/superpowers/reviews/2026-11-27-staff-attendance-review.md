# Final review — Phase 6 Slice 2: Staff Attendance

Plan: `docs/superpowers/plans/2026-11-27-staff-attendance-plan.md`
Spec: `docs/superpowers/specs/2026-11-27-staff-attendance-design.md`
Range: 8c68988..45a42e5.

Verdict: **With fixes**. No Critical issues.

## Fixes applied

- **Important**: partial unique indexes in `rls.sql` used snake_case columns (`staff_id`, `deleted_at`) while Prisma generates camelCase columns (no field-level `@map`). Quoted identifiers now used: `"staffId"`, `"studentId"`, `"date"`, `"deletedAt"`. Cost: if a deployed DB was actually created with snake_case columns (e.g. via migration), these indexes would need the opposite casing — must confirm against live DB before relying on the constraint. Note the project-wide RLS policies use the same snake_case assumption; that is pre-existing and out of this slice's scope.
- Minor: empty `PATCH` now short-circuits to avoid a no-op UPDATE audit log.
- Minor: broadened RBAC matrix test to assert the full 5-permission split.
- Minor: added HTTP 400 `INVALID_TIME_RANGE` supertest case.

## Rulings / deferred minors

- Final: Ruling: pre-checks run outside `$transaction`; concurrent inserts could both pass validation, one hits P2002 → generic 409 without domain code — same limitation as Slice 1, no real-DB integration test available. Cost: rare concurrent duplicate returns generic 409.
- Final: minor (deferred): `update`/`softDelete` use `where: { id }` rather than school-scoped predicate; safe because `before` is fetched with schoolId in the same transaction.
- Final: minor (deferred): `writeAuditLog(tx: any)` looseness — `Prisma.TransactionClient` is incompatible with this project's tx type (same as prior slices).
- Final: minor (deferred): redundant double DTO parse (route middleware + controller), consistent with all prior modules.
- Final: minor (deferred): trailing-newline style nits.
- Final: declined (reviewer): SUPER_ADMIN can't reach these routes without `req.user.schoolId`; pre-existing across all modules. `x-school-id` ignored, fails closed to user's own school — safe.

## Verification

318 server tests + 80 shared tests pass; typecheck and build clean. All 3 tasks complete.
