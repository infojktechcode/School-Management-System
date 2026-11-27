# Final review — Phase 6 Slice 1: Student Attendance

Plan: `docs/superpowers/plans/2026-11-27-student-attendance-plan.md`
Spec: `docs/superpowers/specs/2026-11-27-student-attendance-design.md`
Range: fe93e5f..9558728, fixes in subsequent commits.

Verdict before fixes: **No** — 2 Critical, 3 Important, 3 Minor.

## Fixes applied

- **Critical**: `requireTenant` never resolved `req.schoolId` because routers mount `authenticate` (which only sets `req.user`) without `tenantMiddleware`; every attendance request returned 400. Fixed centrally in `server/src/middleware/tenant.ts`: `requireTenant` falls back to `req.user.schoolId`, repairing all modules. Added HTTP-level supertest coverage (`tests/attendance.routes.test.ts`) asserting 200 list, 409 + `ATTENDANCE_DUPLICATE`, 404 + `STUDENT_NOT_FOUND`. Cost if wrong: none — verified over real Express app.
- **Critical**: soft delete left the total `@@unique([studentId, date])` slot occupied, so re-recording failed with a generic P2002 409. Removed the schema constraint; added partial unique index `attendances_student_date_live_idx ... WHERE deleted_at IS NULL` to `server/prisma/rls.sql`. Cost: DB-level uniqueness now requires running `rls.sql` after `db:push` (already the documented deployment step for RLS); service-level duplicate checks remain authoritative.
- **Important**: duplicate students within one bulk batch bypassed pre-validation → generic P2002. Service now detects repeated studentIds, returns 409 `ATTENDANCE_DUPLICATE` with `details.entries`. Cost: none.
- **Important**: PARENT/STUDENT inherited school-wide `attendance:read` via `SELF_SERVICE_PERMISSIONS` (previously inert). Removed until a self-only row filter exists, per spec. Cost: none.
- **Important**: no HTTP-level tests — added 3 supertest tests through the real router. Cost: none.

## Rulings / deferred minors

- Final: Ruling: read-then-write duplicate checks are not concurrency-safe — accepted, consistent with prior timetable ruling; no DB-level integration test available in sandbox. Cost: two simultaneous creates for the same student/date could collide (DB unique index on live rows prevents the duplicate row, but one request gets generic 409).
- Final: Ruling: `recordedBy` reassigned to correcting user on update — spec silent; audit `before` retains original. Cost: none material.
- Final: minor (deferred): `orderBy: { date: 'desc' }` has no `id` tiebreaker; page boundaries can shift for same-date rows.
- Final: minor (deferred): controller re-parses query DTO already validated by route middleware.
- Final: minor (deferred): explicit `Prisma.AttendanceGetPayload<object>[]` annotation on bulk results adds no value.
- Final: minor (deferred): `writeAuditLog(tx: any)` looseness, copied from existing services.

## Verification

299 server tests + 79 shared tests pass; typecheck and build clean. All 4 tasks complete.
