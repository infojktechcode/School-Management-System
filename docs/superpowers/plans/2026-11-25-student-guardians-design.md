# StudentGuardian Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the StudentGuardian management module allowing linking guardians to students with primary contact designation, RBAC enforcement, and audit logging.

**Architecture:** Add DTOs in `@school-mgmt/shared`, implement service logic with Prisma transactions and manual audit logging in `server/src/modules/students/guardian.service.ts`, controllers in `guardian.controller.ts`, routes in `guardian.routes.ts`, and comprehensive unit tests.

**Tech Stack:** Express, TypeScript, Prisma, Zod, Vitest.

**Spec:** Vertical Slice 2 - Student Guardians (One primary contact per student).

## Global Constraints
- Exactly one primary guardian per student (enforced in service logic / transaction).
- School-scoped queries and mutations.
- Audit logs written for every mutation in the same transaction.
- RBAC permissions: `student:read`, `student:create`, `student:update`, `student:delete`.

## Review Focus
1. What happens if a user tries to set a second guardian as primary without unsetting the existing primary? (Service should automatically unset the previous primary or throw a clear validation error).
2. What happens if a guardian is linked from a different school? (Must fail tenant scoping check).
3. Soft delete / cascading considerations: Guardian removal vs student removal.

---

### Task 1: Shared DTOs for Student Guardians

**Files:**
- Create: `shared/src/dtos/guardian.ts`
- Modify: `shared/src/index.ts`
- Test: `shared/src/dtos/guardian.test.ts` (or add to existing zod tests)

**Interfaces:**
- Produces: `LinkGuardianDto`, `UpdateGuardianLinkDto` Zod schemas and TypeScript types.

- [ ] **Step 1: Write Zod schema tests in `shared/src/zod/index.test.ts` or `shared/src/dtos/guardian.test.ts`**
- [ ] **Step 2: Implement `shared/src/dtos/guardian.ts`**
- [ ] **Step 3: Export from `shared/src/index.ts`**
- [ ] **Step 4: Run shared tests and typecheck**

### Task 2: Guardian Service Logic & Tests

**Files:**
- Create: `server/src/modules/students/guardian.service.ts`
- Create: `server/tests/guardian.service.test.ts`

**Interfaces:**
- Consumes: `LinkGuardianDto`, `UpdateGuardianLinkDto` from `@school-mgmt/shared`.
- Produces: `GuardianService` class methods: `linkGuardian`, `updateLink`, `removeLink`, `getStudentGuardians`.

- [ ] **Step 1: Write failing unit tests in `server/tests/guardian.service.test.ts`**
- [ ] **Step 2: Implement `server/src/modules/students/guardian.service.ts` with primary contact handling and audit logging**
- [ ] **Step 3: Run unit tests and verify pass**
- [ ] **Step 4: Commit**

### Task 3: Guardian Controller, Routes & App Wiring

**Files:**
- Create: `server/src/modules/students/guardian.controller.ts`
- Create: `server/src/modules/students/guardian.routes.ts`
- Modify: `server/src/modules/students/student.routes.ts` or mount separately under `/api/v1/students/:studentId/guardians`
- Modify: `server/src/app.ts`

**Interfaces:**
- Produces: Guardian API endpoints (`POST /api/v1/students/:studentId/guardians`, `PATCH /api/v1/students/:studentId/guardians/:guardianId`, `DELETE /api/v1/students/:studentId/guardians/:guardianId`).

- [ ] **Step 1: Implement `guardian.controller.ts` and `guardian.routes.ts`**
- [ ] **Step 2: Mount routes in `app.ts` or `student.routes.ts`**
- [ ] **Step 3: Run full server test suite and typecheck**
- [ ] **Step 4: Commit**
