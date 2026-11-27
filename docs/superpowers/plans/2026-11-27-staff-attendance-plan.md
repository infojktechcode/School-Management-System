# Phase 6 Slice 2: Staff Attendance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Staff Attendance — clock in/out recording, single + bulk day entry, corrections, soft deletes, per-action RBAC, tenant scoping, and audit logging.

**Architecture:** Express module under `server/src/modules/staff-attendance/` mirroring the Slice 1 `attendance` module. Prisma queries scoped by `schoolId` from tenant middleware. Mutations in transactions with audit logs. Soft delete via `deletedAt`; uniqueness of live rows via partial SQL index.

**Tech Stack:** Node.js, Express, TypeScript, Prisma, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-27-staff-attendance-design.md`.

## Global Constraints

- Tenant isolation: `schoolId` ALWAYS from `req.schoolId`; never from body. Every query scopes `{ schoolId, deletedAt: null }`.
- Per-action permissions, ONE per route: `staff_attendance:create`, `staff_attendance:read`, `staff_attendance:update`, `staff_attendance:delete`, `staff_attendance:bulk_create`.
- Unique `(staffId, date)` for live rows → 409 `STAFF_ATTENDANCE_DUPLICATE`; partial index in `prisma/rls.sql` excludes soft-deleted rows.
- Cross-entity FK check: `staffId` must exist in same school with `deletedAt: null`.
- `clockIn`/`clockOut` HH:MM 24h format; if both present, `clockIn < clockOut` → 400 `INVALID_TIME_RANGE`.
- Bulk create atomic: pre-validate all rows (including duplicates within the batch), reject whole batch with `details.entries`, then write all rows + audit logs in ONE transaction.
- Every mutation (`CREATE`/`UPDATE`/`DELETE`) writes `auditLog` in SAME transaction.
- Conventions: service throws `Error` with `statusCode`, controller uses `AppError(404)`, response `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, routes typed `ExpressRouter`.

## Review Focus

1. Tenant context resolution through the real router (the prior slice found `requireTenant` was broken globally) — HTTP test asserting GET returns 200 and queries carry the user's schoolId.
2. Bulk atomicity: repeated staff in batch or unknown staff rejects whole batch with `details` and no writes — service + HTTP tests.
3. Soft-deleted rows free the unique slot — schema has no total `@@unique`; `rls.sql` has the partial index; service duplicate probe asserts `deletedAt: null`.
4. Clock time validation — invalid format rejected by DTO regex; `clockIn >= clockOut` rejected by service with 400 code.
5. Error codes propagate to HTTP (409/404/400) — supertest assertions.

---

### Task 1: Schema, DTOs and RBAC

**Files:** Modify `server/prisma/schema.prisma`, `server/prisma/rls.sql`, `shared/src/constants/permissions.ts`, `shared/src/constants/roles.ts`, `shared/src/index.ts`, `shared/src/constants/rbac.test.ts`; create `shared/src/dtos/staff-attendance.ts`.

**Interfaces:** Produces the staff-attendance DTOs and 5 permissions.

- [ ] Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])` to `StaffAttendance`; remove any total `@@unique([staffId, date])`.
- [ ] Add partial unique index `staff_attendances_staff_date_live_idx ... WHERE deleted_at IS NULL` to `server/prisma/rls.sql`; run `cd server && pnpm db:generate`.
- [ ] Add permissions `STAFF_ATTENDANCE_CREATE/READ/UPDATE/DELETE/BULK_CREATE` with values `staff_attendance:*`; add `staff_attendance` group to `PERMISSION_GROUPS`.
- [ ] Assign: ADMIN all 5; ACADEMIC_LEAD read only; TEACHING read only; BURSAR read only; PARENT/STUDENT none.
- [ ] Create `shared/src/dtos/staff-attendance.ts`:

```ts
import { z } from 'zod';
const status = z.enum(['PRESENT', 'ABSENT', 'LATE', 'ON_LEAVE']);
const time = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);

export const CreateStaffAttendanceDto = z.object({
  staffId: z.string().uuid(),
  date: z.union([z.string().date(), z.date()]),
  clockIn: time.optional().nullable(),
  clockOut: time.optional().nullable(),
  status: status.default('PRESENT'),
  notes: z.string().max(500).optional().nullable(),
});
export type CreateStaffAttendanceDto = z.infer<typeof CreateStaffAttendanceDto>;

export const BulkStaffAttendanceDto = z.object({
  date: z.union([z.string().date(), z.date()]),
  entries: z.array(z.object({
    staffId: z.string().uuid(),
    clockIn: time.optional().nullable(),
    clockOut: time.optional().nullable(),
    status: status.optional(),
    notes: z.string().max(500).optional().nullable(),
  })).min(1).max(200),
});
export type BulkStaffAttendanceDto = z.infer<typeof BulkStaffAttendanceDto>;

export const UpdateStaffAttendanceDto = z.object({
  clockIn: time.optional().nullable(),
  clockOut: time.optional().nullable(),
  status: status.optional(),
  notes: z.string().max(500).optional().nullable(),
});
export type UpdateStaffAttendanceDto = z.infer<typeof UpdateStaffAttendanceDto>;

export const StaffAttendanceQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  staffId: z.string().uuid().optional(),
  status: status.optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type StaffAttendanceQueryDto = z.infer<typeof StaffAttendanceQueryDto>;
```

- [ ] Export DTOs from `shared/src/index.ts`; add RBAC tests; run `cd shared && pnpm test && pnpm build` and `cd server && pnpm typecheck`; commit (`feat(shared+schema): add staff attendance DTOs, permissions, soft-delete field`).

---

### Task 2: Staff Attendance Service and Tests

**Files:** Create `server/src/modules/staff-attendance/staff-attendance.service.ts`, `server/tests/staff-attendance.service.test.ts`.

**Interfaces:** Produces `staffAttendanceService` with `findAll`, `findById`, `create`, `createBulk`, `update`, `softDelete`.

- [ ] Write failing tests (vi.hoisted mocks) for all Review Focus items plus list filters, findById null cases, create success/duplicate/FK/time-range, update, softDelete.
- [ ] Run to confirm FAIL.
- [ ] Implement service mirroring `AttendanceService` with: `staff.findFirst({ id, schoolId, deletedAt: null })` FK check; duplicate probes with `deletedAt: null`; in-batch duplicate detection; `clockIn < clockOut` validation; one audit log per row in bulk; `DbClient` structural type for tx-compatible helpers.
- [ ] Run until green; commit (`feat(server): add staff attendance service`).

---

### Task 3: Controller and Routes

**Files:** Create `server/src/modules/staff-attendance/staff-attendance.controller.ts`, `staff-attendance.routes.ts`, `index.ts`; modify `server/src/app.ts`.

**Interfaces:** Consumes service; produces routes at `/api/v1/staff-attendance`.

- [ ] Controller mirrors `AttendanceController` with 6 handlers (`createBulk` → 201).
- [ ] Routes: GET `/` + `/:id` → `staff_attendance:read`; POST `/` → `:create`; POST `/bulk` → `:bulk_create`; PATCH `/:id` → `:update`; DELETE `/:id` → `:delete`; all behind `authenticate` + `requireTenant`.
- [ ] Mount in `app.ts`; add `tests/staff-attendance.routes.test.ts` supertest coverage (GET 200 with tenant fallback, 409 + code, 404 + code).
- [ ] Run `cd server && pnpm typecheck && pnpm test`; commit (`feat(server): add staff attendance controller and routes`).

---

## Execution note

Execution method supplied: **native** (inline), with one independent whole-branch review afterward.
