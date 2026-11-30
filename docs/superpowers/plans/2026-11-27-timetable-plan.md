# Phase 5 Slice 2: Timetable Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Timetable module — Timetable and TimetableEntry with CRUD, conflict detection, teacher/room conflict validation, per-action RBAC, tenant scoping, soft deletes, and audit logging.

**Architecture:** Express modules under `server/src/modules/timetable/` following Academic Calendar patterns. Prisma queries scoped by `schoolId` from tenant middleware. Mutations in transactions with audit logs. Soft deletes via `deletedAt` (to be added to models).

**Tech Stack:** Node.js, Express, TypeScript, Prisma, Zod, Vitest.

**Spec:** Phase 5 Academic Management — Slice 2: Timetable.

## Global Constraints

- **Tenant isolation:** `schoolId` ALWAYS from `req.schoolId` (tenant middleware). Never from body/query. Every read/mutation scopes `{ schoolId, deletedAt: null }`.
- **Per-action permissions, one per route:** `timetable:read` GET, `timetable:create` POST, `timetable:update` PATCH, `timetable:delete` DELETE. Never an array requiring all.
- **Unique keys per school:** `Timetable.name` (per term/academicYear/classLevel/stream combo) → 409 `TIMETABLE_DUPLICATE`; `TimetableEntry` unique per `(timetableId, dayOfWeek, period)` enforced by Prisma @@unique.
- **Audit logging:** every mutation (`CREATE`, `UPDATE`, `DELETE`) writes `auditLog` in SAME transaction.
- **Cross-entity references:** 
  - `Timetable.academicYearId` must exist and belong to same school
  - `Timetable.termId` must exist, belong to same school, and belong to the academicYear
  - `Timetable.classLevelId` (optional) must exist and belong to same school
  - `Timetable.streamId` (optional) must exist, belong to same school, and belong to the classLevel
  - `TimetableEntry.subjectId` must exist and belong to same school
  - `TimetableEntry.teacherId` (optional) must be Teacher in same school, isActive=true
- **Conflict detection (core feature):**
  - Teacher cannot have two entries at same dayOfWeek/period in same term (across all their timetables)
  - Room cannot have two entries at same dayOfWeek/period in same term
  - Stream cannot have two entries at same dayOfWeek/period in same term
- **Conventions match Student/Staff/Academic modules:** folder `server/src/modules/timetable/`, service throws `Error` with `statusCode`, controller uses `AppError(404)`, response shape `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, `validate(Dto)` / `validate(Dto, 'query')`, routes typed `ExpressRouter`.

## Review Focus

1. Duplicate unique fields in same scope return 409, not Prisma P2002 (create and update).
2. Cross-school references on `academicYearId`, `termId`, `classLevelId`, `streamId`, `subjectId`, `teacherId` rejected before write.
3. Term must belong to the specified academicYear (validated on create/update).
4. Stream must belong to the specified classLevel (validated on create/update).
5. Teacher conflict: same teacher, same dayOfWeek, same period, same term → 409 `TEACHER_CONFLICT`.
6. Room conflict: same room, same dayOfWeek, same period, same term → 409 `ROOM_CONFLICT`.
7. Stream conflict: same stream, same dayOfWeek, same period, same term → 409 `STREAM_CONFLICT`.
8. Soft-deleted rows excluded from lists/lookups; cross-school reads/deletes cannot see/mutate other schools' data.
9. Audit log row committed in same transaction as mutation.

---

### Task 1: Schema Updates, Shared DTOs, and RBAC

**Files:**
- Modify: `server/prisma/schema.prisma` (add `deletedAt` + index to `Timetable`, `TimetableEntry`)
- Modify: `shared/src/constants/permissions.ts` (add granular timetable permissions)
- Modify: `shared/src/constants/roles.ts` (assign permissions to roles)
- Create: `shared/src/dtos/timetable.ts`
- Modify: `shared/src/index.ts` (export timetable DTOs)
- Modify: `shared/src/constants/rbac.test.ts` (assertions)

**Interfaces:**
- Produces: DTOs (`CreateTimetableDto`, `UpdateTimetableDto`, `TimetableQueryDto`, `CreateTimetableEntryDto`, `UpdateTimetableEntryDto`, `TimetableEntryQueryDto`), granular permissions.

**Steps:**

- [ ] **Step 1: Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])`** to `Timetable` and `TimetableEntry` in `server/prisma/schema.prisma` (before `createdAt`). For `TimetableEntry`, add via relation to Timetable's schoolId.
- [ ] **Step 2: Run `cd server && pnpm db:generate`** — expected: Prisma Client generated.
- [ ] **Step 3: Add granular permissions** to `shared/src/constants/permissions.ts`:

```ts
// Timetable
TIMETABLE_CREATE: 'timetable:create',
TIMETABLE_READ: 'timetable:read',
TIMETABLE_UPDATE: 'timetable:update',
TIMETABLE_DELETE: 'timetable:delete',
TIMETABLE_ENTRY_CREATE: 'timetable_entry:create',
TIMETABLE_ENTRY_READ: 'timetable_entry:read',
TIMETABLE_ENTRY_UPDATE: 'timetable_entry:update',
TIMETABLE_ENTRY_DELETE: 'timetable_entry:delete',
```

- [ ] **Step 4: Assign permissions** in `shared/src/constants/roles.ts`:
  - `ADMIN_PERMISSIONS`: all 8 new permissions
  - `ACADEMIC_LEAD_PERMISSIONS`: all READ + CREATE + UPDATE (no DELETE)
  - `TEACHING_PERMISSIONS`: READ only for Timetable, TimetableEntry
  - `BURSAR`: none (timetable not relevant)
- [ ] **Step 5: Create `shared/src/dtos/timetable.ts`** with Zod schemas matching Prisma enums/fields:

```ts
import { z } from 'zod';

export const CreateTimetableDto = z.object({
  name: z.string().max(100).optional(),
  academicYearId: z.string().uuid(),
  termId: z.string().uuid(),
  classLevelId: z.string().uuid().optional(),
  streamId: z.string().uuid().optional(),
});
export type CreateTimetableDto = z.infer<typeof CreateTimetableDto>;

export const UpdateTimetableDto = CreateTimetableDto.partial();
export type UpdateTimetableDto = z.infer<typeof UpdateTimetableDto>;

export const TimetableQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  academicYearId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  streamId: z.string().uuid().optional(),
});
export type TimetableQueryDto = z.infer<typeof TimetableQueryDto>;

export const CreateTimetableEntryDto = z.object({
  timetableId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6), // 0=Sunday, 6=Saturday
  period: z.number().int().min(1).max(20),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/), // HH:MM
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  subjectId: z.string().uuid(),
  teacherId: z.string().uuid().optional().nullable(),
  room: z.string().max(50).optional().nullable(),
});
export type CreateTimetableEntryDto = z.infer<typeof CreateTimetableEntryDto>;

export const UpdateTimetableEntryDto = CreateTimetableEntryDto.partial().omit({ timetableId: true });
export type UpdateTimetableEntryDto = z.infer<typeof UpdateTimetableEntryDto>;

export const TimetableEntryQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  timetableId: z.string().uuid().optional(),
  dayOfWeek: z.coerce.number().int().min(0).max(6).optional(),
  subjectId: z.string().uuid().optional(),
  teacherId: z.string().uuid().optional(),
});
export type TimetableEntryQueryDto = z.infer<typeof TimetableEntryQueryDto>;
```

- [ ] **Step 6: Export DTOs** in `shared/src/index.ts` (`export * from './dtos/timetable.js';`).
- [ ] **Step 7: Add RBAC tests** in `shared/src/constants/rbac.test.ts` for the new permissions.
- [ ] **Step 8: Run `cd shared && pnpm test && pnpm build`** and `cd server && pnpm typecheck`.
- [ ] **Step 9: Commit** (`feat(shared+schema): add timetable DTOs, permissions, soft-delete fields`).

---

### Task 2: Timetable Service and Tests

**Files:**
- Create: `server/src/modules/timetable/timetable.service.ts`
- Create: `server/tests/timetable.service.test.ts`

**Interfaces:**
- Consumes: Timetable DTOs, Prisma `timetable`, `academicYear`, `term`, `classLevel`, `stream`, `auditLog`.
- Produces: `timetableService` with `findAll`, `findById`, `create`, `update`, `softDelete`.

**Steps:** Same pattern as AcademicYearService, with Timetable-specific logic:

- `create`/`update`: validate `academicYearId`, `termId`, `classLevelId`, `streamId` exist and belong to school; validate term belongs to academicYear; validate stream belongs to classLevel; duplicate `name` per term/academicYear/classLevel/stream → 409 `TIMETABLE_DUPLICATE`.
- `findAll`: accepts filters for `academicYearId`, `termId`, `classLevelId`, `streamId`.
- Every mutation in `prisma.$transaction` with `writeAuditLog`.

---

### Task 3: TimetableEntry Service and Tests

**Files:**
- Create: `server/src/modules/timetable/timetable-entry.service.ts`
- Create: `server/tests/timetable-entry.service.test.ts`

**Interfaces:**
- Consumes: TimetableEntry DTOs, Prisma `timetableEntry`, `timetable`, `subject`, `teacher`, `auditLog`.
- Produces: `timetableEntryService` with `findAll`, `findById`, `create`, `update`, `softDelete`.

**Steps:** Same pattern, with conflict detection as the core feature:

- `create`/`update`: validate `timetableId` exists and belongs to school; validate `subjectId` exists and belongs to school; validate `teacherId` (optional) is Teacher in same school, isActive=true; validate `dayOfWeek` (0-6), `period` (1-20), `startTime` < `endTime`.
- **Conflict detection (inside transaction, before create/update):**
  - Teacher conflict: if `teacherId` provided, check no other `TimetableEntry` in same term (via timetable→termId) with same `teacherId`, `dayOfWeek`, `period` (excluding current entry on update) → 409 `TEACHER_CONFLICT`.
  - Room conflict: if `room` provided, check no other entry in same term with same `room`, `dayOfWeek`, `period` → 409 `ROOM_CONFLICT`.
  - Stream conflict: check no other entry in same term for same stream (via timetable→streamId) with same `dayOfWeek`, `period` → 409 `STREAM_CONFLICT`.
- `findAll`: accepts filters for `timetableId`, `dayOfWeek`, `subjectId`, `teacherId`.
- Every mutation in `prisma.$transaction` with `writeAuditLog`.

---

### Task 4: Timetable Controllers

**Files:**
- Create: `server/src/modules/timetable/timetable.controller.ts`
- Create: `server/src/modules/timetable/timetable-entry.controller.ts`

**Interfaces:** Each consumes its service, produces controller with `findAll`, `findById`, `create`, `update`, `softDelete`.

**Steps:** Mirror `StudentController`/`StaffController`. Run `cd server && pnpm typecheck`. Commit.

---

### Task 5: Timetable Routes and App Mount

**Files:**
- Create: `server/src/modules/timetable/timetable.routes.ts`
- Create: `server/src/modules/timetable/timetable-entry.routes.ts`
- Create: `server/src/modules/timetable/index.ts` (barrel export)
- Modify: `server/src/app.ts`

**Interfaces:** Consumes controllers, produces mounted routes at `/api/v1/timetables`, `/api/v1/timetable-entries`.

**Steps:**
- [ ] Create routes with per-action RBAC (one permission per route).
- [ ] Mount in `app.ts` under `/api/v1/timetables`, `/api/v1/timetable-entries`.
- [ ] Run `cd server && pnpm typecheck && pnpm test` — all pass.
- [ ] Commit (`feat(server): wire timetable routes`).

---

## Design Decisions

### Conflict Detection Scope
Conflicts are checked **per term** (not per timetable) because:
- A teacher/room/stream cannot be double-booked across multiple timetables in the same term
- Multiple timetables may exist for the same term (e.g., different class levels, or a master timetable + per-stream timetables)
- The `TimetableEntry` links to `Timetable` which links to `Term`, so we check conflicts by joining through to `termId`

### Day of Week Convention
- 0 = Sunday, 6 = Saturday (ISO-8601 compatible, common in Kenya)
- Periods 1-20 (configurable max, covers typical school day)

### Time Format
- `HH:MM` 24-hour format (e.g., "08:00", "14:30")
- Validated via regex, `startTime` < `endTime` enforced in service

### Stream/ClassLevel Optional on Timetable
- A timetable can be at term level (no classLevel/stream) — e.g., a master timetable
- Or at classLevel level (no stream) — e.g., all streams in a class follow same timetable
- Or at stream level — specific to one stream
- Entries always belong to a timetable, so stream context flows from timetable → streamId

### TeacherAssignment vs TimetableEntry
- `TeacherAssignment` = what subjects a teacher teaches for which class/stream (academic planning)
- `TimetableEntry` = when/where those classes happen (scheduling)
- They are separate but related; timetable entries should ideally respect teacher assignments

---

## Prerequisites

- Phase 5 Slice 1 (Academic Calendar) complete — AcademicYear, Term, ClassLevel, Stream models exist with `deletedAt`
- Teacher model exists with `schoolId`, `isActive`
- Subject model exists with `schoolId`
- Phase 4 (Staff/Teacher) complete — permissions infrastructure in place