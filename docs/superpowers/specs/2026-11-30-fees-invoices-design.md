# Phase 7 Slice 1: Fee Configuration & Invoicing — Design

## Intent

Let a school define fee categories and structures per academic year/term/class level, then generate student invoices with line items, track balances, and manage due dates.

## Goals

- FeeCategory CRUD — unique `(schoolId, name)`, `isMandatory` flag
- FeeStructure CRUD — category + academic year + optional term/class level, amount (KES)
- StudentInvoice CRUD — unique `(schoolId, invoiceNumber)`, auto-numbering, status (UNPAID/PARTIAL/PAID/OVERDUE/CANCELLED), balance computation
- InvoiceItem CRUD — line items tied to fee categories, quantity × amount
- Invoice generation for a class/term from fee structures (one invoice per student)
- Tenant isolation, granular RBAC, soft deletes, audit logging

## Non-goals

- Payment recording and reconciliation (Slice 2)
- M-Pesa Daraja integration (Slice 4)
- Discounts, scholarships, expenses (Slice 3)
- Fee analytics/reporting (Phase 9)

## Constraints

- Models exist: `FeeCategory`, `FeeStructure`, `StudentInvoice`, `InvoiceItem` — **none has `deletedAt`**; add with `@@index([schoolId, deletedAt])` where they have schoolId. InvoiceItem scoped via invoice relation.
- Unique `(schoolId, name)` on FeeCategory and `(schoolId, invoiceNumber)` on StudentInvoice must become partial live-row indexes in `rls.sql` (quoted camelCase columns, per established convention).
- Cross-entity FK checks: classLevel/academicYear/term in same school; term belongs to academicYear; student in school.
- Invoice `balance = totalAmount - paidAmount`; status derived unless explicitly overridden (CANCELLED is manual).
- `invoiceNumber` auto-generated per school if not supplied (e.g. `INV-{year}-{sequence}`); must be unique per school under partial index.
- Invoice generation: for each active student in classLevel+term, create an invoice from applicable fee structures (those matching academicYear, term/classLevel, with category isMandatory), with one InvoiceItem per structure.
- `schoolId` from `req.schoolId`; every query `deletedAt: null`.
- Every mutation + audit log in same `$transaction`.
- Conventions from Phases 5–6: service throws `Error` with `statusCode`/`code`, controller uses `AppError(404)`, response `{ success, message, data, meta? }`, DTOs from `@school-mgmt/shared`, routes `ExpressRouter`.

## Approaches considered

1. **Four services (FeeCategory, FeeStructure, Invoice, InvoiceItem)** — clean boundaries, matches prior multi-service slices. Chosen.
2. **One finance service** — rejected; conflates config with billing and makes RBAC messy.
3. **No InvoiceItem model** (store amounts on invoice only) — rejected; loses per-fee breakdown needed for receipts and reports.

## Design

**Permissions (granular):** `fee_category:create/read/update/delete`, `fee_structure:create/read/update/delete`, `invoice:create/read/update/delete`, `invoice_item:create/read/update/delete`, `invoice:generate` (13). ADMIN all; BURSAR all (finance owner); ACADEMIC_LEAD read only; TEACHING none; PARENT/STUDENT none (self-service invoices later).

**DTOs** (`shared/src/dtos/finance.ts`): CRUD + query DTOs for the four models, plus `GenerateInvoicesDto` (`academicYearId`, `termId`, `classLevelId`). Decimal fields accepted as numbers (KES, 2 decimals).

**Services** under `server/src/modules/finance/`:
- `fee-category.service.ts`, `fee-structure.service.ts` — CRUD with duplicate guards and FK validation
- `invoice.service.ts` — CRUD, balance/status recalculation, `generate()` for a class/term in one transaction with audit logs
- `invoice-item.service.ts` — CRUD scoped via invoice

**Routes** at `/api/v1/fee-categories`, `/api/v1/fee-structures`, `/api/v1/invoices`, `/api/v1/invoice-items`; generation: `POST /invoices/generate`.

## Builder latitude

- Exact invoice-number format (recommend `INV-{YYYY}-{schoolSequence padded 5}`)
- Whether generation skips students who already have an invoice for the term (recommend skip)
- Status recalculation policy on payment (Slice 2 will handle; here compute on create/update only)
