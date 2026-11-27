# Phase 6 Slice 3: Examinations & Marks — Design

## Intent

Manage examination periods, the subjects examined in each, and student marks with automatic grade/points assignment using the school's grading scale.

## Goals

- Examination CRUD (name, type CAT/MID_TERM/END_TERM/MOCK/NATIONAL, academic year, term, dates, `isPublished`)
- ExaminationSubject CRUD (max marks, pass marks, optional exam date) with unique `(examinationId, subjectId)`
- Mark entry: single + bulk (per exam/subject, whole class), with grade + points computed from percentage
- Marks cannot exceed max marks; duplicate `(examinationId, studentId, subjectId)` → 409
- Tenant isolation, granular RBAC, soft deletes, audit logging

## Non-goals

- GradingSystem/GradingScale CRUD and ReportCards (Slice 4)
- Publishing results to parents (Phase 8 notifications)
- CBC competency assessment beyond grade/points fields (Slice 4)

## Constraints

- Models exist: `Examination` (schoolId, academicYearId, termId, name, examType, startDate, endDate, isPublished), `ExaminationSubject` (examinationId, subjectId, maxMarks, passMarks, examDate), `Mark` (examinationId, studentId, subjectId, marksObtained Decimal, maxMarks, grade, points, remarks, recordedBy).
- `Examination` and `ExaminationSubject` have **no `deletedAt`** — add with indexes.
- `Mark` has **no `deletedAt`** — add; unique `(examinationId, studentId, subjectId)` must become a partial live-row index in `rls.sql`.
- Reuse existing Zod schemas where possible (`examinationSchema`, `marksSchema` in `shared/src/zod/index.ts`) but define module DTOs in `shared/src/dtos/examination.ts` for consistency with other slices.
- Grading: reuse `gradeFromPercentage` / `KENYA_GRADING_SYSTEM` from `shared/src/constants/grading.ts` + `shared/src/utils/validation.ts`. Default to traditional 8-4-4 scale; custom school grading systems arrive in Slice 4.
- `schoolId` from `req.schoolId`; all queries `deletedAt: null`.
- FK validation: academicYear and term in school (term belongs to academicYear); subject in school; student in school.
- Published exams: mark writes rejected with 409 `EXAM_PUBLISHED` unless admin? Decision: reject all mark mutations when `isPublished=true` (simple, predictable).
- Bulk mark entry atomic with `details` of offending rows; recompute grade/points on update.

## Approaches considered

1. **Three services (Exam, ExamSubject, Mark)** — clean boundaries, mirrors Phase 5's four-service pattern. Chosen.
2. **One combined service** — fewer files but mixes scopes and makes RBAC/audit messy. Rejected.
3. **Skip exam subjects; store maxMarks on Mark only** — loses exam-level subject configuration. Rejected.

## Design

**Permissions (granular):** `examination:create/read/update/delete`, `examination_subject:create/read/update/delete`, `mark:create/read/update/delete`, `mark:bulk_create` (13). ADMIN all; ACADEMIC_LEAD all except delete; TEACHING read for exams/subjects, create/update/bulk for marks; BURSAR read marks; PARENT/STUDENT none (self-service later).

**DTOs** (`shared/src/dtos/examination.ts`): `CreateExaminationDto`, `UpdateExaminationDto`, `ExaminationQueryDto`; `CreateExaminationSubjectDto`, `UpdateExaminationSubjectDto`; `CreateMarkDto`, `BulkMarkDto`, `UpdateMarkDto`, `MarkQueryDto`. Dates accept `YYYY-MM-DD` strings or Date; marks are numbers with `0 <= marks <= maxMarks`.

**Services** under `server/src/modules/examination/`:
- `examination.service.ts` — CRUD + publish toggle (`setPublished`), validates term belongs to academicYear, name unique per term → 409 `EXAMINATION_DUPLICATE`
- `examination-subject.service.ts` — CRUD, unique `(examinationId, subjectId)` → 409 `EXAMINATION_SUBJECT_DUPLICATE`, FK checks
- `mark.service.ts` — single + bulk entry, grade/points computation, duplicate → 409 `MARK_DUPLICATE`, reject when exam published, recompute on update; bulk validates all rows first

**Routes** mounted at `/api/v1/examinations`, `/api/v1/examination-subjects`, `/api/v1/marks` with one permission per route. Bulk: `POST /marks/bulk`.

## Builder latitude

- Exact error wording
- Grade computation helper location (service vs shared util — recommend shared util already present)
- Whether publish toggle is PATCH or dedicated action route (recommend `PATCH /examinations/:id/publish`)
