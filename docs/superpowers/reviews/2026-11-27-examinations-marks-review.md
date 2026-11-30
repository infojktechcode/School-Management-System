# Final review — Phase 6 Slice 3: Examinations & Marks

Range: 9f9d026..a830d70. Verdict before fixes: **No** (1 Critical, 5 Important, 7 Minor).

## Fixes applied

- **Critical**: publish gating was check-then-write outside `$transaction`, allowing a concurrent publish to slip marks into a published exam. All mark mutations (`create`, `createBulk`, `update`, `softDelete`) now run validation inside the transaction and call `lockUnpublishedExam()`, an atomic conditional `updateMany` on `isPublished: false` that holds a row lock until commit and fails with 409 `EXAM_PUBLISHED`. Added bulk/soft-delete publish tests (353 server tests total).
- **Important**: fractional percentages (e.g. 79.5) fell between integer grade bands and silently stored null grades. `calculateGrade` in `@school-mgmt/shared` now uses continuous descending bands, caps at scale max, and has boundary tests at 79.5/74.5.
- **Important**: marks accepted any school subject with client-supplied `maxMarks`, enabling grade inflation. Mark create/bulk now require a live `ExaminationSubject` config for `(exam, subject)` and derive `maxMarks` from it; unconfigured subject → 404 `EXAMINATION_SUBJECT_NOT_FOUND`. Added tests.
- **Important**: children of soft-deleted exams stayed live. All examination-subject and mark predicates now scope `examination: { schoolId, deletedAt: null }`.
- **Important**: bulk pre-validation moved inside the transaction (duplicate, student existence, marks); HTTP tests added for publish and marks domain codes.
- **Important minor**: `?isPublished=false` was parsed as `true` by `z.coerce.boolean()` — fixed with explicit string transform accepting booleans too.
- Minor: `subjectId` now applied in subject list filter; omitted from update DTO; unused `targetTerm` removed.

## Rulings / deferred minors

- Final: Ruling: pre-validation checks (other than the exam lock) still run before insert inside the same transaction; no explicit `FOR UPDATE` on student/mark rows. Cost: two concurrent bulk submissions for the same student could still hit the partial index and get a generic P2002 409 rather than `MARK_DUPLICATE` with details — rare under single-admin mark entry.
- Final: minor (deferred): `isPublished` remains settable via generic PATCH `/examinations/:id` as well as the publish route; both use `examination:update` and audit as UPDATE. Spec permits toggling; no separate publish permission required.
- Final: minor (deferred): `passMarks` default (40) independent of `maxMarks` can yield INVALID_PASS_MARKS for maxMarks 30. Callers can set both.
- Final: minor (deferred): `writeAuditLog(tx: any)` looseness, consistent with all prior slices.
- Final: minor (deferred): controllers re-parse DTOs already validated by middleware; harmless.
- Final: declined (reviewer): legacy permission keys, no RLS policies on tables without school_id, partial indexes in rls.sql rather than migrations, setPublished delegating to update, stale JWT permissions — all pre-existing or explicitly permitted.

## Verification

353 server tests + 82 shared tests pass; typecheck and build clean. All 4 tasks complete.
