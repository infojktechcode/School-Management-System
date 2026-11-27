# Phase 6 Slice 3: Examinations & Marks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Examinations, ExaminationSubjects, and Marks with CRUD, publish gating, grade/points computation, bulk mark entry, soft deletes, per-action RBAC, tenant scoping, and audit logging.

**Architecture:** Three Express modules under `server/src/modules/examination/` mirroring Academic Calendar's multi-service pattern. Prisma queries scoped by `schoolId`. Mutations in transactions with audit logs. Soft delete via `deletedAt`; live-row uniqueness via partial SQL indexes.

**Spec:** `docs/superpowers/specs/2026-11-27-examinations-marks-design.md`.

## Global Constraints

- `schoolId` ALWAYS from `req.schoolId`; every query `deletedAt: null`.
- Per-action permissions, one per route: `examination:*`, `examination_subject:*`, `mark:*` including `mark:bulk_create`.
- Duplicates → 409 with domain codes: `EXAMINATION_DUPLICATE`, `EXAMINATION_SUBJECT_DUPLICATE`, `MARK_DUPLICATE`.
- Cross-entity FK checks (same school): academicYear, term (must belong to academicYear), subject, student.
- Mark writes rejected when `examination.isPublished = true` → 409 `EXAM_PUBLISHED`.
- Marks must satisfy `0 <= marksObtained <= maxMarks`; grade/points computed via `gradeFromPercentage` from `@school-mgmt/shared`.
- Bulk mark entry atomic; pre-validate all rows (including duplicates within batch) with `details.entries`; one audit log per row.
- Every mutation + audit log in same `$transaction`.
- Conventions: service throws `Error` with `statusCode`, controller `AppError(404)`, response `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, routes `ExpressRouter`.

## Review Focus

1. Publish gating — no mark create/update/delete/bulk when exam published; HTTP + service tests.
2. Grade/points computation — percentage → correct grade/points from KENYA scale; test boundary values (80 → A, 0 → E).
3. Bulk atomicity — duplicate student/subject in batch or marks > max rejected with domain code + details, no writes.
4. Cross-school FK + term-in-academicYear validation — each FK checked before write.
5. Soft-deleted rows free unique slots (partial indexes with quoted camelCase columns in `rls.sql`).

---

### Task 1: Schema, DTOs, RBAC

**Files:** Modify `server/prisma/schema.prisma`, `server/prisma/rls.sql`, `shared/src/constants/permissions.ts`, `roles.ts`, `index.ts`, `rbac.test.ts`; create `shared/src/dtos/examination.ts`.

**Interfaces:** Produces examination DTOs and 13 permissions.

- [ ] Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])` to `Examination`, `ExaminationSubject`, `Mark`; remove total `@@unique([examinationId, subjectId])` and `@@unique([examinationId, studentId, subjectId])`.
- [ ] Add partial indexes in `rls.sql` with quoted camelCase columns: `examination_subjects_exam_subject_live_idx` on `("examinationId", "subjectId")` and `marks_exam_student_subject_live_idx` on `("examinationId", "studentId", "subjectId")`, both `where "deletedAt" is null`. Run `pnpm db:generate`.
- [ ] Add 13 permissions with values `examination:create/read/update/delete`, `examination_subject:create/read/update/delete`, `mark:create/read/update/delete`, `mark:bulk_create`; add groups.
- [ ] Assign: ADMIN all; ACADEMIC_LEAD all except delete; TEACHING examination/subject read + mark create/update/bulk/read; BURSAR mark read; PARENT/STUDENT none.
- [ ] Create `shared/src/dtos/examination.ts` with `CreateExaminationDto`, `UpdateExaminationDto`, `ExaminationQueryDto`, `CreateExaminationSubjectDto`, `UpdateExaminationSubjectDto`, `CreateMarkDto`, `BulkMarkDto`, `UpdateMarkDto`, `MarkQueryDto`. Dates = `z.union([z.string().date(), z.date()])`; marks = numbers; exam type enum CAT/MID_TERM/END_TERM/MOCK/NATIONAL.
- [ ] Export DTOs, add RBAC tests, verify shared test/build + server typecheck, commit.

---

### Task 2: Examination & ExaminationSubject Services + Tests

**Files:** Create `server/src/modules/examination/examination.service.ts`, `examination-subject.service.ts`, and matching tests in `server/tests/`.

**Interfaces:** Produce `examinationService` (findAll, findById, create, update, setPublished, softDelete) and `examinationSubjectService` (findAll, findById, create, update, softDelete).

- [ ] Write failing tests covering: list scoping/filters, findById null, create FK validation (term belongs to academicYear), duplicate name → 409, update, setPublished toggle, softDelete; subject create/update duplicate → 409, FK checks.
- [ ] Implement both services mirroring AcademicYear patterns; audit logs in transactions.
- [ ] Run tests green; commit.

---

### Task 3: Mark Service + Tests

**Files:** Create `server/src/modules/examination/mark.service.ts`, `server/tests/mark.service.test.ts`.

**Interfaces:** Produce `markService` with findAll, findById, create, createBulk, update, softDelete.

- [ ] Write failing tests covering all Review Focus items, including grade computation boundaries, published-exam rejection, bulk atomicity, duplicate domain codes.
- [ ] Implement: FK checks (exam, student, subject in school); `marksObtained <= maxMarks`; grade/points via shared util; duplicate `(examinationId, studentId, subjectId)` with `deletedAt: null` → 409; reject writes when exam published; in-batch duplicate detection with `details.entries`; one audit log per row in bulk.
- [ ] Run green; commit.

---

### Task 4: Controllers, Routes, App Mount

**Files:** Create 3 controllers, 3 route files, `index.ts`; modify `server/src/app.ts`; add HTTP tests.

**Interfaces:** Routes at `/api/v1/examinations`, `/api/v1/examination-subjects`, `/api/v1/marks`; bulk at `POST /marks/bulk`; publish at `PATCH /examinations/:id/publish`.

- [ ] Controllers mirror prior slices; routes with one permission per route; mount in app.ts.
- [ ] Add supertest coverage for tenant resolution + 409/404 codes.
- [ ] Verify typecheck + full suite; commit.

---

## Execution note

Execution method supplied: **native** (inline), with one independent whole-branch review afterward.
