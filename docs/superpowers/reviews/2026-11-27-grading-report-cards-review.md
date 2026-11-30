# Final review — Phase 6 Slice 4: Grading Systems & Report Cards

Range: d77583d..120d835. Verdict: **With fixes**. No Critical issues.

## Fixes applied

- **Important**: total `@@unique([schoolId, name])` / `@@unique([gradingSystemId, gradeName])` retained after soft delete was added, so deleted names could not be reclaimed. Replaced with partial live-row indexes in `rls.sql` using quoted camelCase columns.
- **Important**: renaming a grading scale to an existing grade name bypassed the duplicate guard → generic P2002. Added duplicate-name probe on update with `NOT: { id }`.
- **Important**: `classLevelId` on report cards was never validated as belonging to the tenant. Added `validateClassLevel(schoolId, id)` on create/update (`CLASS_LEVEL_NOT_FOUND`).
- **Important**: report card generation ranked globally and wrote `classLevelId: null`. Now derives each student's class level, ranks within `(classLevelId, term)` buckets (dense ranking, ties share position), persists the class level, and updates `classLevelId` on regenerate.
- **Important**: overlap tests pinned the inclusive `lte/gte` predicate rather than mocking return values only.
- Minor: `isCbc` query filter now parses `"false"` correctly; `publishedAt` accepts full ISO timestamps.

## Rulings / deferred minors

- Final: Ruling: pre-write duplicate checks run outside `$transaction` for grading systems/report cards, leaving a small race window. Consistent with all prior slices; no concurrency SLA. Cost: rare concurrent duplicate returns a bare 409 rather than the domain code.
- Final: minor (deferred): no HTTP 403 RBAC test (plan lists it); HTTP tests follow the established supertest-with-mocked-auth pattern.
- Final: minor (deferred): no upper bounds on grading scale `minMarks`/`maxMarks`/`points`; over-range values surface as a Prisma 400 rather than a Zod validation error.
- Final: minor (deferred): `isCbc` flag unused during report card generation (non-goal).
- Final: minor (deferred): `writeAuditLog(tx: any)` looseness, consistent with all prior modules.
- Final: declined (reviewer): optional grading-system lookup in Slice 3 mark computation, client-supplied `publishedAt`, Decimal→number float tie edges, PDF/parent portal, TEACHING holding `report_card:publish` (plan mandates it) — all permitted or non-goals.

## Verification

384 server tests + 83 shared tests pass; typecheck and build clean. All 4 tasks complete.
