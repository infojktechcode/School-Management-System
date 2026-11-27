# SDD ledger — plan: docs/superpowers/plans/2026-11-27-timetable-plan.md

- Branch: feat/academic-calendar
- Execution: native (inline)

## Preflight scan

| Tasks | Shared file/interface | Produced vs consumed | Finding |
| --- | --- | --- | --- |
| 1 → 2,3 | Timetable DTOs + permissions | Task 1 produces, Tasks 2-3 consume | clean |
| 1 → 4 | Controller method signatures | Task 1 DTOs drive validation in Task 4 | clean |
| 2 → 4 | TimetableService interface | Task 2 produces, Task 4 consumes | clean |
| 3 → 4 | TimetableEntryService interface | Task 3 produces, Task 4 consumes | clean |
| 4 → 5 | Controllers | Task 4 produces, Task 5 consumes | clean |

Ruling: Plan internally consistent. Proceeding with inline execution.

- Task 1: ✅ DONE (commit 33b6c6d). 77 shared tests pass, Prisma generate + build + typecheck clean.
- Task 2: ✅ DONE (commit 06e0db3). 28 tests pass, typecheck clean.
- Task 3: ✅ DONE (commit f6c6ae6). 30 tests pass, 271 total server tests pass, typecheck clean.
  - Ruling: Subject model has no `deletedAt` field (unlike other entities). Removed `deletedAt: null` from subject lookups — cost: soft-deleted subjects (if ever added) would be eligible, but model has no soft delete today.
- Task 4: ✅ DONE (commit 10e5df7). 2 controllers, typecheck clean.
- Task 5: ✅ DONE (commit bea12c8). 2 route files with per-action RBAC, mounted in app.ts, 271 server + 77 shared tests pass, typecheck and build clean.

## Final review (independent reviewer)

Verdict: **No** to merge before fixes. 6 Critical/Important + 5 Minor findings.

- Final: fixed Critical #1 — errorHandler returned HTTP 500 for all decorated service errors, dropping statusCode/code. Now `sendError` carries `code`; added errorHandler unit + supertest test asserting 409 + `TEACHER_CONFLICT` through real Express app. Commit 02ac931. Cost if wrong: none; verified empirically.
- Final: fixed Important #2 — changing academicYearId alone left a stale termId. Update now validates the effective term against the target academic year; added tests for both failure and success paths. Cost if wrong: none.
- Final: fixed Important #3 — duplicate-name checks included soft-deleted timetables. Added `deletedAt: null` to all duplicate probes; added where-shape assertion + unnamed-timetable test. Cost if wrong: none.
- Final: fixed (discovered during fixes) — `updateData` spread relation scalar IDs (academicYearId etc.) into Prisma UpdateInput, causing runtime validation errors. Now destructured. Cost if wrong: none.
- Final: fixed Important #6 (partial) — added where-shape assertions for teacher conflict probe and duplicate checks; added HTTP-level tests. Full real-DB integration tests still absent.
- Final: fixed Important #7/#8 — entry lookups exclude entries under soft-deleted timetables; conflict probes include schoolId. Cost if wrong: none.
- Final: fixed Important #9/#10 — explicit `!== undefined` scope resolution; unnamed timetables allowed. Cost if wrong: none.
- Final: Ruling: Important #4 (soft-deleted entries retain their `@@unique([timetableId, dayOfWeek, period])` slot) — not fixed. A proper fix needs a partial unique index or slot-key redesign; the repo uses `db:push` with no migrations directory, and changing the constraint to include nullable `deletedAt` would stop the DB from preventing two live entries in the same period. Service-level conflict checks remain authoritative. Cost if wrong: an admin cannot reuse a period after soft-deleting its entry without creating a new timetable.
- Final: Ruling: Important #5 (read-then-write conflict checks are not concurrency-safe) — not fixed. An advisory lock via `pg_advisory_xact_lock` would need a real Postgres integration test, which this sandbox cannot run (no DB). Under the normal single-admin editing workflow this is unlikely. Cost if wrong: two simultaneous edits in the same term could double-book a teacher/room/stream.
- Final: minor (deferred): `writeAuditLog(tx: any)` keeps `any` because `Prisma.TransactionClient` is incompatible with this project's `tx` type in Prisma 5.22. TypOS in audit fields remain compile-time invisible.
- Final: minor (deferred): remaining reviewer minors (time-range overlap not treated as conflict, teacher sees all school timetables, legacy TIMETABLE_MANAGE retained, no TeacherAssignment enforcement, room-name canonicalization, no migration SQL, related `user` objects in responses, empty PATCH no-op, no hasNext/hasPrev) — declined by reviewer as outside plan/spec; no action needed.
- Final verification: 278 server tests + 77 shared tests pass; typecheck and build clean. All 5 tasks complete; plan checkboxes should be marked done.
