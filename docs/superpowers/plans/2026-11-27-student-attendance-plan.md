# Phase 6 Slice 1: Student Attendance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Student Attendance — single + bulk class recording, corrections, soft deletes, per-action RBAC, tenant scoping, and audit logging.

**Architecture:** Express module under `server/src/modules/attendance/` following Staff/Academic patterns. Prisma queries scoped by `schoolId` from tenant middleware. Mutations in transactions with audit logs. Soft delete via `deletedAt` (frees the unique `(studentId, date)` key under Postgres NULL semantics).

**Tech Stack:** Node.js, Express, TypeScript, Prisma, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-27-student-attendance-design.md`.

## Global Constraints

- Tenant isolation: `schoolId` ALWAYS from `req.schoolId`; never from body/query. Every query scopes `{ schoolId, deletedAt: null }`.
- Per-action permissions, ONE per route: `attendance:create`, `attendance:read`, `attendance:update`, `attendance:delete`, `attendance:bulk_create`. Never arrays.
- Unique `(studentId, date)` per school → 409 `ATTENDANCE_DUPLICATE` on create/bulk; never raw Prisma P2002.
- Cross-entity FK checks (same school): `studentId`, `classLevelId`, `termId`.
- Bulk create is atomic: validate all rows first; on any invalid/duplicate row, reject whole batch with `details` listing offending indexes; then write all rows + audit logs in ONE transaction.
- Audit logging: every mutation (`CREATE`, `UPDATE`, `DELETE`) writes `auditLog` in SAME transaction.
- Conventions: folder `server/src/modules/attendance/`, service throws `Error` with `statusCode`, controller uses `AppError(404)`, response `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, `validate(Dto)` / `validate(Dto, 'query')`, routes typed `ExpressRouter`.

## Review Focus

1. Bulk partial failure — one bad student in a class batch must reject the whole batch with no rows written; test: `createBulk` with one duplicate student asserts no `create` calls and `details` contains the index.
2. Duplicate after soft delete — deleted record must not block re-recording same student/date; test: create where the duplicate probe mock returns null but asserts `where` includes `deletedAt: null`.
3. Cross-school FK — student/classLevel/term from another school rejected before write; test: each FK lookup mock returns null, assert 404 with the right code.
4. Date immutability on update — changing `date`/`studentId` must not corrupt the unique key; test: `UpdateAttendanceDto` omits those fields at DTO level.
5. HTTP error codes — 409 `ATTENDANCE_DUPLICATE` and 404 codes reach clients (error handler fix from Phase 5); test: service error objects carry `statusCode`/`code`.

---

### Task 1: Schema, DTOs and RBAC

**Files:**
- Modify: `server/prisma/schema.prisma` (`Attendance`: add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])`)
- Modify: `shared/src/constants/permissions.ts` (5 granular attendance permissions)
- Modify: `shared/src/constants/roles.ts` (role assignments)
- Create: `shared/src/dtos/attendance.ts`
- Modify: `shared/src/index.ts`, `shared/src/constants/rbac.test.ts`

**Interfaces:**
- Produces: `CreateAttendanceDto`, `BulkAttendanceDto`, `UpdateAttendanceDto`, `AttendanceQueryDto`, granular permissions.

- [ ] **Step 1: Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])` to `Attendance`** in `server/prisma/schema.prisma` before `createdAt`.
- [ ] **Step 2: Run `cd server && pnpm db:generate`** — expected: Prisma Client generated.
- [ ] **Step 3: Add permissions** to `shared/src/constants/permissions.ts`: `ATTENDANCE_CREATE: 'attendance:create'`, `ATTENDANCE_READ: 'attendance:read'`, `ATTENDANCE_UPDATE: 'attendance:update'`, `ATTENDANCE_DELETE: 'attendance:delete'`, `ATTENDANCE_BULK_CREATE: 'attendance:bulk_create'`; add `attendance` group to `PERMISSION_GROUPS`. Keep existing `ATTENDANCE_RECORD`/`ATTENDANCE_READ` for backward compatibility.
- [ ] **Step 4: Assign in `shared/src/constants/roles.ts`**: ADMIN all 5; ACADEMIC_LEAD all except delete; TEACHING all except delete; BURSAR/PARENT/STUDENT none new (keep existing coarse ones).
- [ ] **Step 5: Create `shared/src/dtos/attendance.ts`**:

```ts
import { z } from 'zod';

export const CreateAttendanceDto = z.object({
  studentId: z.string().uuid(),
  classLevelId: z.string().uuid(),
  termId: z.string().uuid(),
  date: z.union([z.string().date(), z.date()]),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'SICK']),
  remarks: z.string().max(500).optional().nullable(),
});
export type CreateAttendanceDto = z.infer<typeof CreateAttendanceDto>;

export const BulkAttendanceDto = z.object({
  classLevelId: z.string().uuid(),
  termId: z.string().uuid(),
  date: z.union([z.string().date(), z.date()]),
  entries: z.array(z.object({
    studentId: z.string().uuid(),
    status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'SICK']),
    remarks: z.string().max(500).optional().nullable(),
  })).min(1).max(200),
});
export type BulkAttendanceDto = z.infer<typeof BulkAttendanceDto>;

export const UpdateAttendanceDto = z.object({
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'SICK']).optional(),
  remarks: z.string().max(500).optional().nullable(),
  classLevelId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
});
export type UpdateAttendanceDto = z.infer<typeof UpdateAttendanceDto>;

export const AttendanceQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  studentId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'SICK']).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type AttendanceQueryDto = z.infer<typeof AttendanceQueryDto>;
```

- [ ] **Step 6: Export DTOs** in `shared/src/index.ts`.
- [ ] **Step 7: Add RBAC tests** in `shared/src/constants/rbac.test.ts` asserting the role split from Step 4.
- [ ] **Step 8: Verify**: `cd shared && pnpm test && pnpm build` and `cd server && pnpm typecheck` — all clean.
- [ ] **Step 9: Commit** (`feat(shared+schema): add student attendance DTOs, permissions, soft-delete field`).

---

### Task 2: Attendance Service and Tests

**Files:**
- Create: `server/src/modules/attendance/attendance.service.ts`
- Create: `server/tests/attendance.service.test.ts`

**Interfaces:**
- Consumes: Attendance DTOs, Prisma `attendance`, `student`, `classLevel`, `term`, `auditLog`.
- Produces: `attendanceService` with `findAll`, `findById`, `create`, `createBulk`, `update`, `softDelete`.

- [ ] **Step 1: Write failing tests** (vi.hoisted mock pattern) covering all five Review Focus items plus: list filters (student/classLevel/term/status/date range), findById null for wrong-school/deleted, create success + audit, duplicate → 409, update success + audit, softDelete + audit.
- [ ] **Step 2: Run `cd server && pnpm vitest run tests/attendance.service.test.ts`** — expected: FAIL (module missing).
- [ ] **Step 3: Implement `AttendanceService`**:
  - `findAll(schoolId, query)`: where `{ schoolId, deletedAt: null, ...filters }`, `date` range via `gte`/`lte`, orderBy `date: 'desc'`.
  - `findById(schoolId, id)`: `{ id, schoolId, deletedAt: null }` → null if missing.
  - `create(schoolId, data, actorId, ip)`: validate student/classLevel/term in same school (404 codes `STUDENT_NOT_FOUND`, `CLASS_LEVEL_NOT_FOUND`, `TERM_NOT_FOUND`); duplicate check `{ schoolId, studentId, date, deletedAt: null }` → 409 `ATTENDANCE_DUPLICATE`; `$transaction` create + audit.
  - `createBulk(schoolId, data, actorId, ip)`: single `student.findMany` with `id in [...], schoolId, deletedAt: null`; any missing → 404 with `details` of indexes; single `attendance.findMany` for existing `(studentId, date)` pairs → 409 with `details`; then ONE `$transaction` writing all rows + one audit log per row.
  - `update(schoolId, id, data, actorId, ip)`: revalidate changed classLevel/term; `$transaction` update + audit. `date`/`studentId` not in DTO.
  - `softDelete(schoolId, id, actorId, ip)`: `$transaction` set `deletedAt` + audit.
- [ ] **Step 4: Run tests until green** — expected: all pass.
- [ ] **Step 5: Commit** (`feat(server): add attendance service with bulk recording and duplicate checks`).

---

### Task 3: Attendance Controller

**Files:**
- Create: `server/src/modules/attendance/attendance.controller.ts`

**Interfaces:**
- Consumes: `attendanceService`, Attendance DTOs.
- Produces: `attendanceController` with `findAll`, `findById`, `create`, `createBulk`, `update`, `softDelete`.

- [ ] **Step 1: Implement controller** mirroring `StaffController`: parse query with `AttendanceQueryDto`, body with `CreateAttendanceDto`/`BulkAttendanceDto`/`UpdateAttendanceDto`, `AppError(404)` on null, response shape `{ success, message, data, meta? }`, 201 on create/bulk.
- [ ] **Step 2: Run `cd server && pnpm typecheck`** — expected: clean.
- [ ] **Step 3: Commit** (`feat(server): add attendance controller`).

---

### Task 4: Attendance Routes and App Mount

**Files:**
- Create: `server/src/modules/attendance/attendance.routes.ts`
- Create: `server/src/modules/attendance/index.ts`
- Modify: `server/src/app.ts`

**Interfaces:**
- Consumes: `attendanceController`.
- Produces: routes mounted at `/api/v1/attendance`.

- [ ] **Step 1: Create routes** with one permission per route: GET `/` and `/:id` → `attendance:read`; POST `/` → `attendance:create`; POST `/bulk` → `attendance:bulk_create`; PATCH `/:id` → `attendance:update`; DELETE `/:id` → `attendance:delete`. All behind `authenticate` + `requireTenant`; query DTO validation on GET `/`.
- [ ] **Step 2: Mount in `app.ts`** at `/api/v1/attendance`.
- [ ] **Step 3: Verify**: `cd server && pnpm typecheck && pnpm test` — all pass.
- [ ] **Step 4: Commit** (`feat(server): wire attendance routes`).

---

## Execution note

Execution method already supplied by the human partner: **native** (inline in this session), followed by one independent whole-branch review. No execution handoff question needed.
