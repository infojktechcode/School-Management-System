# Phase 6 Slice 4: Grading Systems & Report Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement configurable grading systems/scales and report card generation with computed totals, averages, dense-ranked positions, and publishing.

**Architecture:** Three Express modules under `server/src/modules/grading/` mirroring the examination module. Prisma queries scoped by `schoolId`. Mutations in transactions with audit logs. Soft delete via `deletedAt`; live-row uniqueness via partial SQL index.

**Spec:** `docs/superpowers/specs/2026-11-27-grading-report-cards-design.md`.

## Global Constraints

- `schoolId` ALWAYS from `req.schoolId`; every query `deletedAt: null`.
- Per-action permissions, one per route: `grading_system:*`, `grading_scale:*`, `report_card:*` incl. `report_card:generate` and `report_card:publish`.
- Unique `(schoolId, name)` for grading systems; unique `(gradingSystemId, gradeName)` for scales; unique live `(studentId, termId)` for report cards → 409 domain codes.
- Only one default grading system per school: setting `isDefault=true` unsets others in same transaction.
- Grading scale ranges must not overlap within a system → 409 `GRADING_SCALE_OVERLAP`.
- Report card generation: total = sum of marksObtained for student's marks in the term's exams; average = total / count; position = dense rank within classLevel+term by average.
- `publishedAt` set via publish route; published cards are read-only for updates/deletes → 409 `REPORT_CARD_PUBLISHED`.
- Every mutation + audit log in same `$transaction`.
- Conventions: service throws `Error` with `statusCode`, controller `AppError(404)`, response `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, routes `ExpressRouter`.

## Review Focus

1. Default grading system uniqueness — setDefault unsets others atomically; no school ends with two defaults.
2. Scale overlap rejection — two scales whose `[min,max]` ranges intersect in the same system → 409.
3. Report card generation math — totals/averages/dense-rank positions correct; ties share position; upsert semantics (no duplicates on regenerate).
4. Published cards read-only — update/delete rejected with `REPORT_CARD_PUBLISHED`.
5. Tenant scope + soft-delete partial index — children scoped via parent `deletedAt: null`; unique index uses quoted camelCase columns in `rls.sql`.

---

### Task 1: Schema, DTOs, RBAC

**Files:** Modify `server/prisma/schema.prisma`, `server/prisma/rls.sql`, `shared/src/constants/permissions.ts`, `roles.ts`, `index.ts`, `rbac.test.ts`; create `shared/src/dtos/grading.ts`.

**Interfaces:** Produces grading DTOs and 14 permissions.

- [ ] Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])` to `GradingSystem` and `ReportCard`; add `deletedAt` to `GradingScale` with `@@index([gradingSystemId, deletedAt])`; remove total `@@unique([studentId, termId])` from ReportCard.
- [ ] Add partial index in `rls.sql`: `report_cards_student_term_live_idx` on `("studentId", "termId") where "deletedAt" is null`. Run `pnpm db:generate`.
- [ ] Add 14 permissions with `grading_system:*`, `grading_scale:*`, `report_card:*` values incl. `report_card:generate`, `report_card:publish`; add groups.
- [ ] Assign: ADMIN all; ACADEMIC_LEAD all except delete; TEACHING report_card read + generate + publish; BURSAR report_card read; PARENT/STUDENT none.
- [ ] Create `shared/src/dtos/grading.ts` with CRUD/query DTOs for all three models plus `GenerateReportCardsDto` (`termId`, `classLevelId?`).
- [ ] Export DTOs, add RBAC tests, verify shared test/build + server typecheck, commit.

---

### Task 2: Grading System & Scale Services + Tests

**Files:** Create `server/src/modules/grading/grading-system.service.ts`, `grading-scale.service.ts`, matching tests.

**Interfaces:** Produce `gradingSystemService` (findAll, findById, create, update, setDefault, softDelete) and `gradingScaleService` (findAll, findById, create, update, softDelete).

- [ ] Write failing tests for all Review Focus items relevant to these services: default unsetting, overlap rejection, duplicate codes, tenant scoping, soft delete.
- [ ] Implement services: `setDefault` unsets others in same transaction; scale create/update validates non-overlap within system (409 `GRADING_SCALE_OVERLAP`); unique names → 409 `GRADING_SYSTEM_DUPLICATE` / `GRADING_SCALE_DUPLICATE`; audit logs in transactions; children scoped via parent `deletedAt: null`.
- [ ] Run green; commit.

---

### Task 3: Report Card Service + Tests

**Files:** Create `server/src/modules/grading/report-card.service.ts`, `server/tests/report-card.service.test.ts`.

**Interfaces:** Produce `reportCardService` with findAll, findById, create, update, softDelete, generate, publish.

- [ ] Write failing tests: generation math (totals/average/dense rank with ties), upsert on regenerate, publish gating, manual create duplicate, soft delete, tenant scope.
- [ ] Implement: CRUD with published guard on update/delete; `generate(schoolId, termId, classLevelId?)` loads term's exams → marks per student, aggregates totals/averages, computes dense ranks, upserts report cards in one transaction with audit logs; `publish(schoolId, id, publishedAt?)` sets `publishedAt`.
- [ ] Run green; commit.

---

### Task 4: Controllers, Routes, App Mount

**Files:** Create 3 controllers, 3 route files, `index.ts`; modify `server/src/app.ts`; add HTTP tests.

**Interfaces:** Routes at `/api/v1/grading-systems`, `/api/v1/grading-scales`, `/api/v1/report-cards`; `POST /report-cards/generate`; `PATCH /report-cards/:id/publish`.

- [ ] Controllers mirror prior slices; one permission per route; mount in app.ts.
- [ ] Add supertest coverage for tenant resolution, 409 codes, 404, 403.
- [ ] Verify typecheck + full suite; commit.

---

## Execution note

Execution method supplied: **native** (inline), with one independent whole-branch review afterward.
