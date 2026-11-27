# Phase 6 Slice 2: Staff Attendance — Design

## Intent

Record daily attendance and clock-in/clock-out times for school staff, as a sibling module to student attendance.

## Goals

- One record per staff member per date (`@@unique([staffId, date])` already exists)
- Clock in / clock out with HH:MM times; status `PRESENT | ABSENT | LATE | ON_LEAVE`; notes
- List/filter by school, staff, date range, status; single + bulk day recording (class/team level)
- Corrections via update; soft delete via `deletedAt`
- Tenant isolation, granular RBAC, audit logging — same conventions as Slice 1

## Non-goals

- Payroll computations, leave balances, shift scheduling (future phases)
- Student attendance changes (Slice 1 is complete)
- Biometric/device integration

## Constraints

- Prisma model `StaffAttendance` exists: `schoolId`, `staffId`, `date @db.Date`, `clockIn?`, `clockOut?`, `status` (default PRESENT), `notes?`. **No `deletedAt`** — add with `@@index([schoolId, deletedAt])`.
- `Staff` model has `deletedAt` (added Phase 4) — validate staff in same school and not deleted.
- `schoolId` from `req.schoolId`; every query `deletedAt: null`.
- Unique `(staffId, date)` per school → 409 `STAFF_ATTENDANCE_DUPLICATE`.
- Bulk create (`POST /staff-attendance/bulk`) atomic with `details` of offending indexes, like Slice 1.
- Every mutation + audit log in one `$transaction`.

## Approaches considered

1. **Mirror Slice 1 exactly** (single + bulk + update + soft delete) — chosen for consistency and reuse of proven patterns.
2. **Clock-in-only workflow** (create on first scan, patch on clock-out) — natural for staff but complicates status semantics and bulk recording; can be layered later via update.
3. **Reuse student attendance module with a discriminator** — rejected; Prisma models and status enums differ.

## Design

**Permissions (new, granular):** `staff_attendance:create`, `staff_attendance:read`, `staff_attendance:update`, `staff_attendance:delete`, `staff_attendance:bulk_create`. ADMIN all; ACADEMIC_LEAD read only (staff discipline is admin/principal domain); TEACHING read only (own record view later); BURSAR read (payroll input).

**DTOs** (`shared/src/dtos/staff-attendance.ts`):
- `CreateStaffAttendanceDto` — `staffId uuid`, `date`, `clockIn? HH:MM`, `clockOut? HH:MM`, `status` enum, `notes?`
- `BulkStaffAttendanceDto` — `date`, `entries: [{staffId, clockIn?, clockOut?, status, notes?}]` (1–200)
- `UpdateStaffAttendanceDto` — `clockIn?`, `clockOut?`, `status?`, `notes?` (date/staffId immutable)
- `StaffAttendanceQueryDto` — page/limit, `staffId?`, `status?`, `from?`, `to?`

**Service** (`server/src/modules/staff-attendance/`): same shape as `AttendanceService`, including:
- validate `staffId` via `staff.findFirst({ id, schoolId, deletedAt: null })`
- validate `clockIn < clockOut` when both present → 400 `INVALID_TIME_RANGE`
- duplicate and bulk validation as Slice 1
- audit logs in transactions

**Routes** mounted at `/api/v1/staff-attendance` with one permission per route.

## Builder latitude

- Exact error wording
- Whether bulk audit is one row per record (recommend yes, matching Slice 1)
