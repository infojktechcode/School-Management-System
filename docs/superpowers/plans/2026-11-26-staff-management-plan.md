# Teacher & Staff Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Phase 4 (Teacher & Staff Management): schema support, DTOs, service, controller, routes, RBAC, and tests.

**Architecture:** Express module following the existing `students`/`guardians` layout. Prisma queries scoped by `schoolId` from tenant middleware. All mutations run inside a transaction that also writes an audit log. Soft deletes via `deletedAt`.

**Tech Stack:** Node.js, Express, TypeScript, Prisma, Zod, Vitest.

**Spec:** Phase 4 Teacher & Staff Management (this plan is the authoritative spec for this slice).

## Global Constraints

- **Tenant isolation:** `schoolId` ALWAYS comes from `req.schoolId` (tenant middleware). Never read `schoolId` from request body or query. Every read/mutation scopes by it and excludes `deletedAt: null` rows.
- **Per-action permissions, one per route:** `staff:read` for GET, `staff:create` for POST, `staff:update` for PATCH, `staff:delete` for DELETE. Never pass an array of permissions to a single guard (that would require all of them).
- **Unique staff number per school:** `@@unique([schoolId, staffNumber])`. Duplicate create/update must return HTTP 409 with a clear message and code `STAFF_NUMBER_DUPLICATE`, never a raw Prisma `P2002` error.
- **Audit logging:** every mutation (`CREATE`, `UPDATE`, `DELETE`) writes an `auditLog` entry inside the SAME transaction as the mutation.
- **User linking:** a Staff record's `userId` must (a) exist, (b) belong to the same school (`user.schoolId === schoolId`), and (c) not already be linked to another staff member. Violations return 404/409 before any write.
- **Department linking:** when `departmentId` is supplied, the department must belong to the same school.
- **Permissions seeding:** `staff:*` codes already exist in `PERMISSIONS` and are already in `ROLE_PERMISSIONS`. The seed (`server/prisma/seeds/roles.ts`) is idempotent and derives from those constants. Add RBAC assertions: SCHOOL_ADMIN has all four; CLASS_TEACHER has none (current matrix is none — read-only was optional); PRINCIPAL has all except `staff:delete`.
- **Conventions match the Student module:** folder `server/src/modules/staff/`, service throws `Error` with `statusCode`, controller converts not-found to `AppError(404)`, response shape `{ success, message, data, meta? }`, `validate(Dto)` / `validate(Dto, 'query')`, routes typed `ExpressRouter`, DTOs imported from `@school-mgmt/shared`.

## Review Focus

1. Duplicate `staffNumber` in the same school returns 409, not a Prisma error (create and update).
2. Linking a `userId` from another school, a non-existent user, or a user already linked to another staff record is rejected before any write.
3. Cross-school reads/deletes cannot see or mutate another school's staff; soft-deleted rows are excluded from lists and lookups.
4. Department from another school is rejected.
5. Audit log row is committed in the same transaction as the mutation.

---

### Task 1: Schema, Shared DTOs, and RBAC

**Files:**
- Modify: `server/prisma/schema.prisma` (add `deletedAt` to `Staff`)
- Modify: `shared/src/types/index.ts` (export `./student.js`; pre-existing gap)
- Modify: `shared/src/dtos/guardian.ts` (import `RelationshipType` from `../types/index.js` instead of `@prisma/client`)
- Create: `shared/src/dtos/staff.ts`
- Modify: `shared/src/index.ts` (export staff DTOs)
- Modify: `shared/src/constants/rbac.test.ts`

**Interfaces:**
- Produces: `CreateStaffDto`, `UpdateStaffDto`, `StaffQueryDto` from `@school-mgmt/shared`; Prisma `Staff` with `deletedAt`.

**Steps:**

- [ ] **Step 1: Add `deletedAt DateTime?` to the `Staff` model** in `server/prisma/schema.prisma`, immediately before `createdAt`. Add `@@index([schoolId, deletedAt])` next to the existing `@@index([schoolId])`.
- [ ] **Step 2: Run `cd server && pnpm db:generate`** — expected: Prisma Client generated successfully.
- [ ] **Step 3: Fix shared type exports** — add `export * from './student.js';` to `shared/src/types/index.ts`; change `guardian.ts` to import `RelationshipType` from `../types/index.js`.
- [ ] **Step 4: Create `shared/src/dtos/staff.ts`**:

```ts
import { z } from 'zod';

export const EmploymentTypeEnum = z.enum(['PERMANENT', 'CONTRACT', 'PART_TIME', 'INTERN']);
export type EmploymentTypeEnum = z.infer<typeof EmploymentTypeEnum>;

export const CreateStaffDto = z.object({
  staffNumber: z.string().min(1).max(50),
  userId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  jobTitle: z.string().max(100).optional().nullable(),
  employmentType: EmploymentTypeEnum.default('PERMANENT'),
  dateJoined: z.string().or(z.date()).optional(),
  isActive: z.boolean().default(true),
});
export type CreateStaffDto = z.infer<typeof CreateStaffDto>;

export const UpdateStaffDto = CreateStaffDto.partial();
export type UpdateStaffDto = z.infer<typeof UpdateStaffDto>;

export const StaffQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  departmentId: z.string().uuid().optional(),
  employmentType: EmploymentTypeEnum.optional(),
  isActive: z.coerce.boolean().optional(),
});
export type StaffQueryDto = z.infer<typeof StaffQueryDto>;
```

- [ ] **Step 5: Export staff DTOs** from `shared/src/index.ts` (`export * from './dtos/staff.js';`).
- [ ] **Step 6: Add RBAC tests** in `shared/src/constants/rbac.test.ts`: SCHOOL_ADMIN contains all four `STAFF_*`; CLASS_TEACHER contains none; PRINCIPAL lacks `STAFF_DELETE`.
- [ ] **Step 7: Run `cd shared && pnpm test && pnpm build`** — expected: all shared tests pass, build clean.
- [ ] **Step 8: Commit** (`feat(shared): add staff DTOs, soft-delete field, and RBAC assertions`).

### Task 2: Staff Service and Tests

**Files:**
- Create: `server/src/modules/staff/staff.service.ts`
- Create: `server/tests/staff.service.test.ts`

**Interfaces:**
- Consumes: `CreateStaffDto`, `UpdateStaffDto`, `StaffQueryDto`, Prisma `staff`, `user`, `department`, `auditLog`.
- Produces: `staffService` with `findAll(schoolId, query)`, `findById(schoolId, id)`, `create(schoolId, data, actorId, ip?)`, `update(schoolId, id, data, actorId, ip?)`, `softDelete(schoolId, id, actorId, ip?)`.

**Steps:**

- [ ] **Step 1: Write failing tests** in `server/tests/staff.service.test.ts` using the `vi.hoisted` pattern from `student.service.test.ts`. Cover:
  - list scopes `schoolId` + `deletedAt: null`, paginates, filters search/department/employmentType/isActive.
  - `findById` returns null when not in school or soft-deleted.
  - create: success writes staff + audit log inside transaction; duplicate `staffNumber` in same school → 409 `STAFF_NUMBER_DUPLICATE`; unknown user → 404; user from another school → 404; user already linked to another staff → 409; department from another school → 404.
  - update: success writes audit log; duplicate `staffNumber` (different id) → 409; cross-school/soft-deleted → null; changing `userId` re-runs link checks.
  - softDelete: sets `deletedAt`, writes DELETE audit log, returns false for missing/cross-school.
- [ ] **Step 2: Run the tests and confirm they fail** (`cd server && pnpm vitest run tests/staff.service.test.ts`).
- [ ] **Step 3: Implement `StaffService`** mirroring `StudentService`: `where` includes `schoolId` and `deletedAt: null`; `create` normalizes `staffNumber` (`trim().toUpperCase()`); duplicate check via `findFirst({ where: { schoolId, staffNumber } })`; user checks via `prisma.user.findFirst({ where: { id: userId, schoolId, deletedAt: null } })` then `prisma.staff.findFirst({ where: { userId, NOT: { id } } })`; department check via `prisma.department.findFirst({ where: { id: departmentId, schoolId } })`; every mutation inside `prisma.$transaction` with `writeAuditLog(tx, ...)` casting JSON fields like `StudentService`.
- [ ] **Step 4: Run tests until green** (`cd server && pnpm vitest run tests/staff.service.test.ts`).
- [ ] **Step 5: Commit** (`feat(server): add staff service with tenant scoping, user checks, and audit logging`).

### Task 3: Staff Controller (no route wiring yet)

**Files:**
- Create: `server/src/modules/staff/staff.controller.ts`

**Interfaces:**
- Consumes: `staffService`, DTOs.
- Produces: `staffController` with `findAll`, `findById`, `create`, `update`, `softDelete`.

**Steps:**

- [ ] **Step 1: Implement `StaffController`** mirroring `StudentController`: `schoolId = req.schoolId!`, `actorId = req.user!.id`, `ip = req.ip`; parse params with `z.string().uuid()`; `AppError(404, 'Staff member not found')` when service returns null/false; responses `{ success, message, data }` with list `meta`.
- [ ] **Step 2: Run `cd server && pnpm typecheck`** — expected: clean.
- [ ] **Step 3: Commit** (`feat(server): add staff controller`).

**STOP HERE for human review of the controller before routes are wired.**

### Task 4: Staff Routes and App Mount (DEFERRED — do not execute in this pass)

**Files:**
- Create: `server/src/modules/staff/staff.routes.ts`
- Modify: `server/src/app.ts`

**Steps:**

- [ ] **Step 1: Create routes** with `authenticate`, `requireTenant`, and one permission per route: GET `/` and `/:id` → `requirePermissions('staff:read')`; POST `/` → `staff:create`; PATCH `/:id` → `staff:update`; DELETE `/:id` → `staff:delete`. Use `validate(StaffQueryDto, 'query')` on the list and `validate(CreateStaffDto)` / `validate(UpdateStaffDto)` on writes.
- [ ] **Step 2: Mount** `staffRoutes` at `/api/v1/staff` in `server/src/app.ts`.
- [ ] **Step 3: Run `cd server && pnpm typecheck && pnpm test`** — expected: clean, all tests pass.
- [ ] **Step 4: Commit** (`feat(server): wire staff routes with per-action RBAC`).
