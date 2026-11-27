# Phase 6 Slice 1: Student Attendance — Design

## Intent

Record and query daily attendance for students in a school, supporting both single-student and whole-class bulk recording. Attendance is the foundation for Phase 6 (Attendance & Examination Management) and feeds later report cards and analytics.

## Goals

- Record attendance per student per date with status `PRESENT | ABSENT | LATE | EXCUSED | SICK`
- Bulk-record attendance for a whole class/stream on a given date (the normal teacher workflow)
- List/filter attendance by school, student, class level, term, date range, status
- Update/correct an existing record; soft-delete records
- Tenant isolation, granular RBAC, audit logging — identical to Phases 4/5 conventions

## Non-goals (this slice)

- Staff attendance (Slice 2)
- Examinations, marks, grading, report cards (Slices 3–4)
- Parent notifications / SMS (Phase 8)
- Attendance analytics dashboards (Phase 9)

## Constraints

- Prisma model already exists: `Attendance` with `@@unique([studentId, date])`, `schoolId`, `studentId`, `classLevelId`, `termId`, `date @db.Date`, `status`, `remarks`, `recordedBy`
- No `deletedAt` on `Attendance` yet — must add (with `@@index([schoolId, deletedAt])`)
- `SchoolId` from `req.schoolId` only; never from body
- Cross-entity FK validation: `studentId`, `classLevelId`, `termId` must exist in same school
- Unique `(studentId, date)` per school → 409 `ATTENDANCE_DUPLICATE` on conflict (including bulk partial failures)
- Every mutation in a `$transaction` with `auditLog`

## Approaches considered

1. **Single-record-only API** — simplest, but teachers record 40 students/day; 40 HTTP calls is unusable. Rejected.
2. **Bulk-only API** — no way to correct one student's record. Rejected.
3. **Both single + bulk (chosen)** — `POST /attendance` for one record, `POST /attendance/bulk` for a class/stream/date. Bulk is atomic: validate all rows first, then write all in one transaction; any duplicate/invalid row fails the whole batch with the offending index in `details`. Matches real classroom workflow and keeps invariants simple.

## Design

**Permissions (granular, per-action):** `attendance:create`, `attendance:read`, `attendance:update`, `attendance:delete`, `attendance:bulk_create`. Replace/augment the existing coarse `ATTENDANCE_RECORD`/`ATTENDANCE_READ`. Roles: ADMIN all; ACADEMIC_LEAD all except delete; TEACHING create/read/update/bulk (teachers record attendance); BURSAR none; PARENT/STUDENT read-only for their own (enforced later by row filter — out of scope here, so they get no permission in this slice).

**DTOs** (`shared/src/dtos/attendance.ts`):
- `CreateAttendanceDto` — `studentId uuid`, `classLevelId uuid`, `termId uuid`, `date` (YYYY-MM-DD string or Date), `status` enum, `remarks?`
- `BulkAttendanceDto` — `classLevelId`, `termId`, `date`, `entries: [{ studentId, status, remarks? }]` (min 1, max 200)
- `UpdateAttendanceDto` — `status?`, `remarks?`, `classLevelId?`, `termId?` (date/studentId immutable to preserve the unique key)
- `AttendanceQueryDto` — page/limit, `studentId?`, `classLevelId?`, `termId?`, `status?`, `from?`, `to?`

**Service** (`server/src/modules/attendance/attendance.service.ts`):
- `findAll` / `findById` — school-scoped, `deletedAt: null`
- `create` — FK checks (student in school, classLevel in school, term in school), duplicate `(studentId, date)` check → 409, transaction + audit
- `createBulk` — validate all students in school + all not already recorded for that date (single `findMany` per check), reject whole batch on any failure with `details` listing offending indexes, then one transaction writing all rows + audit logs
- `update` — revalidate FK changes, transaction + audit
- `softDelete` — sets `deletedAt` (unique key becomes reusable because Postgres treats NULLs as distinct)

**Controllers / routes** — mirror StaffController; routes at `/api/v1/attendance` with one permission per route; bulk route is `POST /attendance/bulk` with `attendance:bulk_create`.

**Tests** — service unit tests with `vi.hoisted` mocks (same pattern as Phases 4/5), covering tenant scoping, FK validation, duplicate handling, bulk atomicity, soft-delete reuse, and audit-in-transaction. HTTP-level test for the 409 code path (error handler now supports `code`).

## Builder latitude

- Exact error message wording
- Internal helper decomposition inside the service
- Whether bulk audit logs are one per row or one summary row (recommend one per row, matching mutation-per-row convention)
