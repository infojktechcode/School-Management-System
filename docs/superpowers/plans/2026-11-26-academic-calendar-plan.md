# Phase 5 Slice 1: Academic Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Academic Calendar module — AcademicYear, Term, ClassLevel, Stream with CRUD, per-action RBAC, tenant scoping, soft deletes, and audit logging.

**Architecture:** Express modules under `server/src/modules/academic/` following Student/Staff patterns. Prisma queries scoped by `schoolId` from tenant middleware. Mutations in transactions with audit logs. Soft deletes via `deletedAt` (added to models lacking it).

**Tech Stack:** Node.js, Express, TypeScript, Prisma, Zod, Vitest.

**Spec:** Phase 5 Academic Management — Slice 1: AcademicYear, Term, ClassLevel, Stream.

## Global Constraints

- **Tenant isolation:** `schoolId` ALWAYS from `req.schoolId` (tenant middleware). Never from body/query. Every read/mutation scopes `{ schoolId, deletedAt: null }`.
- **Per-action permissions, one per route:** `academic:read` GET, `academic:create` POST, `academic:update` PATCH, `academic:delete` DELETE. Never an array requiring all.
- **Unique keys per school:** `AcademicYear.name`, `Term.name` (per year), `ClassLevel.code`, `Stream.code` (per classLevel) — enforced via `@@unique` and pre-checks returning 409 with codes `ACADEMIC_YEAR_DUPLICATE`, `TERM_DUPLICATE`, `CLASS_LEVEL_DUPLICATE`, `STREAM_DUPLICATE`.
- **Audit logging:** every mutation (`CREATE`, `UPDATE`, `DELETE`) writes `auditLog` in SAME transaction.
- **Cross-entity references:** `Term.academicYearId` must exist and belong to same school; `Stream.classLevelId` must exist and belong to same school; `Stream.classTeacherId` (optional) must be a Teacher in same school.
- **"Current" flags:** only ONE `AcademicYear.isCurrent=true` per school; only ONE `Term.isCurrent=true` per academic year. Setting one to current unsets others in same scope (inside transaction).
- **Conventions match Student/Staff modules:** folder `server/src/modules/academic/`, service throws `Error` with `statusCode`, controller uses `AppError(404)`, response shape `{ success, message, data, meta? }`, `validate(Dto)` / `validate(Dto, 'query')`, routes typed `ExpressRouter`, DTOs from `@school-mgmt/shared`.

## Review Focus

1. Duplicate unique fields in same scope return 409, not Prisma P2002 (create and update).
2. Cross-school references on `academicYearId`, `classLevelId`, `classTeacherId` rejected before write.
3. "Current" flag: setting `isCurrent=true` unsets prior current in same school/year inside same transaction.
4. Soft-deleted rows excluded from lists/lookups; cross-school reads/deletes cannot see/mutate other schools' data.
5. Audit log row committed in same transaction as mutation.

---

### Task 1: Schema Updates, Shared DTOs, and RBAC

**Files:**
- Modify: `server/prisma/schema.prisma` (add `deletedAt` + index to `AcademicYear`, `Term`, `ClassLevel`, `Stream`)
- Modify: `shared/src/constants/permissions.ts` (add granular academic permissions)
- Modify: `shared/src/constants/roles.ts` (assign permissions to roles)
- Create: `shared/src/dtos/academic.ts`
- Modify: `shared/src/index.ts` (export academic DTOs)
- Modify: `shared/src/constants/rbac.test.ts` (assertions)

**Interfaces:**
- Produces: DTOs (`CreateAcademicYearDto`, `UpdateAcademicYearDto`, `AcademicYearQueryDto`, etc.), granular permissions.

**Steps:**

- [ ] **Step 1: Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])`** to `AcademicYear`, `Term`, `ClassLevel`, `Stream` in `server/prisma/schema.prisma` (before `createdAt`).
- [ ] **Step 2: Run `cd server && pnpm db:generate`** — expected: Prisma Client generated.
- [ ] **Step 3: Add granular permissions** to `shared/src/constants/permissions.ts`:

```ts
// Academic Calendar
ACADEMIC_YEAR_CREATE: 'academic_year:create',
ACADEMIC_YEAR_READ: 'academic_year:read',
ACADEMIC_YEAR_UPDATE: 'academic_year:update',
ACADEMIC_YEAR_DELETE: 'academic_year:delete',
TERM_CREATE: 'term:create',
TERM_READ: 'term:read',
TERM_UPDATE: 'term:update',
TERM_DELETE: 'term:delete',
CLASS_LEVEL_CREATE: 'class_level:create',
CLASS_LEVEL_READ: 'class_level:read',
CLASS_LEVEL_UPDATE: 'class_level:update',
CLASS_LEVEL_DELETE: 'class_level:delete',
STREAM_CREATE: 'stream:create',
STREAM_READ: 'stream:read',
STREAM_UPDATE: 'stream:update',
STREAM_DELETE: 'stream:delete',
```

- [ ] **Step 4: Assign permissions** in `shared/src/constants/roles.ts`:
  - `ADMIN_PERMISSIONS`: all 16 new permissions
  - `ACADEMIC_LEAD_PERMISSIONS`: all READ + CREATE + UPDATE (no DELETE)
  - `TEACHING_PERMISSIONS`: READ only for ClassLevel, Stream; none for AcademicYear/Term
  - `BURSAR`: READ for AcademicYear, Term (for fee structures)
- [ ] **Step 5: Create `shared/src/dtos/academic.ts`** with Zod schemas matching Prisma enums/fields:

```ts
import { z } from 'zod';

export const CreateAcademicYearDto = z.object({
  name: z.string().min(1).max(100),
  startDate: z.string().or(z.date()),
  endDate: z.string().or(z.date()),
  isCurrent: z.boolean().default(false),
});
export type CreateAcademicYearDto = z.infer<typeof CreateAcademicYearDto>;

export const UpdateAcademicYearDto = CreateAcademicYearDto.partial();
export type UpdateAcademicYearDto = z.infer<typeof UpdateAcademicYearDto>;

export const AcademicYearQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  isCurrent: z.coerce.boolean().optional(),
});
export type AcademicYearQueryDto = z.infer<typeof AcademicYearQueryDto>;

// Repeat pattern for Term, ClassLevel, Stream with their specific fields:
// Term: name, startDate, endDate, academicYearId, isCurrent
// ClassLevel: name, code, levelOrder, section
// Stream: name, code, capacity, classLevelId, classTeacherId
```

- [ ] **Step 6: Export DTOs** in `shared/src/index.ts` (`export * from './dtos/academic.js';`).
- [ ] **Step 7: Add RBAC tests** in `shared/src/constants/rbac.test.ts` for the new permissions.
- [ ] **Step 8: Run `cd shared && pnpm test && pnpm build`** and `cd server && pnpm typecheck`.
- [ ] **Step 9: Commit** (`feat(shared+schema): add academic calendar DTOs, permissions, soft-delete fields`).

### Task 2: AcademicYear Service and Tests

**Files:**
- Create: `server/src/modules/academic/academic-year.service.ts`
- Create: `server/tests/academic-year.service.test.ts`

**Interfaces:**
- Consumes: AcademicYear DTOs, Prisma `academicYear`, `auditLog`.
- Produces: `academicYearService` with `findAll`, `findById`, `create`, `update`, `softDelete`, `setCurrent`.

**Steps:**

- [ ] **Step 1: Write failing tests** mirroring `staff.service.test.ts` pattern. Cover:
  - list scopes `schoolId` + `deletedAt: null`, paginates, filters search/isCurrent.
  - `findById` returns null when not in school or soft-deleted.
  - create: success + audit log; duplicate `name` in same school → 409 `ACADEMIC_YEAR_DUPLICATE`; setting `isCurrent=true` unsets prior current in same school.
  - update: duplicate `name` (different id) → 409; cross-school/soft-deleted → null; changing `isCurrent` re-runs current logic.
  - softDelete: sets `deletedAt`, writes DELETE audit log.
  - `setCurrent(id)`: explicit endpoint to set current, unsets others.
- [ ] **Step 2: Run tests to confirm fail.**
- [ ] **Step 3: Implement `AcademicYearService`** mirroring `StudentService`:
  - `where: { schoolId, deletedAt: null }`
  - `create`: normalize `name.trim()`; duplicate check via `findFirst`; if `isCurrent`, unset others in same transaction.
  - `update`: same duplicate/current logic.
  - `setCurrent(id)`: transaction that unsets all then sets one.
  - Every mutation in `prisma.$transaction` with `writeAuditLog`.
- [ ] **Step 4: Run tests until green.**
- [ ] **Step 5: Commit** (`feat(server): add academic year service`).

### Task 3: Term Service and Tests

**Files:**
- Create: `server/src/modules/academic/term.service.ts`
- Create: `server/tests/term.service.test.ts`

**Interfaces:**
- Consumes: Term DTOs, Prisma `term`, `academicYear`, `auditLog`.
- Produces: `termService` with `findAll`, `findById`, `create`, `update`, `softDelete`, `setCurrent`.

**Steps:** Same pattern as Task 2, with Term-specific logic:
- `create`/`update`: validate `academicYearId` exists and belongs to school; duplicate `name` per academicYear → 409 `TERM_DUPLICATE`; `isCurrent` unsets other terms in same academicYear.
- `findAll`: accepts `academicYearId` filter.
- `setCurrent(id)`: unsets other terms in same academicYear.

### Task 4: ClassLevel Service and Tests

**Files:**
- Create: `server/src/modules/academic/class-level.service.ts`
- Create: `server/tests/class-level.service.test.ts`

**Interfaces:**
- Consumes: ClassLevel DTOs, Prisma `classLevel`, `auditLog`.
- Produces: `classLevelService` with `findAll`, `findById`, `create`, `update`, `softDelete`.

**Steps:** Same pattern. Unique: `code` per school → 409 `CLASS_LEVEL_DUPLICATE`. `levelOrder` for sorting.

### Task 5: Stream Service and Tests

**Files:**
- Create: `server/src/modules/academic/stream.service.ts`
- Create: `server/tests/stream.service.test.ts`

**Interfaces:**
- Consumes: Stream DTOs, Prisma `stream`, `classLevel`, `teacher`, `auditLog`.
- Produces: `streamService` with `findAll`, `findById`, `create`, `update`, `softDelete`.

**Steps:** Same pattern. Unique: `code` per `classLevelId` → 409 `STREAM_DUPLICATE`. Validate `classLevelId` exists in same school. Validate `classTeacherId` (optional) is Teacher in same school.

### Task 6: Academic Calendar Controllers

**Files:**
- Create: `server/src/modules/academic/academic-year.controller.ts`
- Create: `server/src/modules/academic/term.controller.ts`
- Create: `server/src/modules/academic/class-level.controller.ts`
- Create: `server/src/modules/academic/stream.controller.ts`

**Interfaces:** Each consumes its service, produces controller with `findAll`, `findById`, `create`, `update`, `softDelete` (+ `setCurrent` for AcademicYear/Term).

**Steps:** Mirror `StudentController`/`StaffController`. Run `cd server && pnpm typecheck`. Commit.

### Task 7: Academic Calendar Routes and App Mount

**Files:**
- Create: `server/src/modules/academic/academic-year.routes.ts`
- Create: `server/src/modules/academic/term.routes.ts`
- Create: `server/src/modules/academic/class-level.routes.ts`
- Create: `server/src/modules/academic/stream.routes.ts`
- Create: `server/src/modules/academic/index.ts` (barrel export)
- Modify: `server/src/app.ts`

**Interfaces:** Consumes controllers, produces mounted routes at `/api/v1/academic-years`, `/api/v1/terms`, `/api/v1/class-levels`, `/api/v1/streams`.

**Steps:**
- [ ] Create routes with per-action RBAC (one permission per route).
- [ ] Mount in `app.ts` under `/api/v1/academic-years`, `/api/v1/terms`, `/api/v1/class-levels`, `/api/v1/streams`.
- [ ] Run `cd server && pnpm typecheck && pnpm test` — all pass.
- [ ] Commit (`feat(server): wire academic calendar routes`).