# Phase 7 Slice 1: Fees & Invoices Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement FeeCategory, FeeStructure, StudentInvoice and InvoiceItem with CRUD, invoice generation from fee structures, balance/status tracking, per-action RBAC, tenant scoping, soft deletes and audit logging.

**Architecture:** Four services under `server/src/modules/finance/` following the Phase 5–6 module pattern. Prisma queries scoped by `schoolId`. Mutations in transactions with audit logs. Soft delete via `deletedAt`; live-row uniqueness via partial SQL indexes.

**Spec:** `docs/superpowers/specs/2026-11-30-fees-invoices-design.md`.

## Global Constraints

- `schoolId` ALWAYS from `req.schoolId`; every query `deletedAt: null`.
- Per-action permissions, one per route: `fee_category:*`, `fee_structure:*`, `invoice:*`, `invoice_item:*`, plus `invoice:generate`.
- Unique `(schoolId, name)` for FeeCategory and `(schoolId, invoiceNumber)` for StudentInvoice → 409 domain codes via partial live-row indexes in `rls.sql` (quoted camelCase columns).
- Cross-entity FK checks (same school): classLevelId, academicYearId, termId (term belongs to academicYear), studentId, feeCategoryId.
- Invoice `balance = totalAmount - paidAmount`; status derived on write except manual CANCELLED.
- Invoice generation for a class+term skips students who already have a live invoice; creates one InvoiceItem per applicable fee structure; all in one transaction with audit logs.
- Every mutation + audit log in same `$transaction`.
- Conventions: service throws `Error` with `statusCode`/`code`, controller `AppError(404)`, response `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, routes `ExpressRouter`.

## Review Focus

1. Invoice generation math: totals, balance, one item per applicable structure; no duplicates on regenerate.
2. Unique invoice numbers per school including soft-deleted rows freed by partial index.
3. Cross-school FK rejection for all references; term-in-academicYear validation.
4. Balance/status consistency after item changes and payment updates (Slice 2 will add payments; here compute on create/update).
5. Tenant scoping through real HTTP router and 409/404 codes reaching clients.

---

### Task 1: Schema, DTOs and RBAC

**Files:** Modify `server/prisma/schema.prisma`, `server/prisma/rls.sql`, `shared/src/constants/permissions.ts`, `roles.ts`, `index.ts`, `rbac.test.ts`; create `shared/src/dtos/finance.ts`.

- [ ] Add `deletedAt DateTime?` + `@@index([schoolId, deletedAt])` to FeeCategory, FeeStructure, StudentInvoice; `deletedAt` to InvoiceItem with `@@index([invoiceId, deletedAt])`; remove total `@@unique([schoolId, name])` and `@@unique([schoolId, invoiceNumber])`.
- [ ] Add partial indexes in `rls.sql`: `fee_categories_school_name_live_idx`, `student_invoices_school_number_live_idx` (camelCase quoted). Run `pnpm db:generate`.
- [ ] Add 13 permissions: `fee_category:*`, `fee_structure:*`, `invoice:*` (incl. `invoice:generate`), `invoice_item:*`; add `finance` details to group. ADMIN and BURSAR all; ACADEMIC_LEAD read only; TEACHING none.
- [ ] Create `shared/src/dtos/finance.ts` with CRUD/query DTOs plus `GenerateInvoicesDto` (academicYearId, termId, classLevelId). Decimal fields as numbers.
- [ ] Export, add RBAC tests, verify shared test/build + server typecheck, commit.

---

### Task 2: Fee Category & Fee Structure Services + Tests

**Files:** `server/src/modules/finance/fee-category.service.ts`, `fee-structure.service.ts`, matching tests.

- [ ] Write failing tests covering duplicate codes/names, cross-school FK, term-in-year, soft delete.
- [ ] Implement CRUD with duplicate guards and FK validation; audit logs in transactions; children scoped via parent `deletedAt: null`.
- [ ] Run green; commit.

---

### Task 3: Invoice & InvoiceItem Services + Tests

**Files:** `server/src/modules/finance/invoice.service.ts`, `invoice-item.service.ts`, matching tests.

- [ ] Write failing tests for: auto invoice numbering, duplicate 409, balance/status computation, generation (totals/items/skip existing), item changes recompute invoice totals, tenant scope.
- [ ] Implement services; `generate()` in one transaction; one audit log per mutation.
- [ ] Run green; commit.

---

### Task 4: Controllers, Routes, App Mount

**Files:** 4 controllers, 4 route files, `index.ts`; modify `server/src/app.ts`; HTTP tests.

- [ ] Controllers mirror prior slices; routes with one permission per route; generation at `POST /invoices/generate`.
- [ ] Mount at `/api/v1/fee-categories`, `/api/v1/fee-structures`, `/api/v1/invoices`, `/api/v1/invoice-items`.
- [ ] Add supertest coverage for tenant resolution, 409/404 codes.
- [ ] Verify `cd server && pnpm typecheck && pnpm test`; commit.

---

## Execution note

Execution method: **native** (inline), with one independent whole-branch review afterward.
