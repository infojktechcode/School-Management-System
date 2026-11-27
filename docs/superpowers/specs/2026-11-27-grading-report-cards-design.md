# Phase 6 Slice 4: Grading Systems & Report Cards — Design

## Intent

Allow schools to configure their own grading scales (traditional 8-4-4 or CBC) and generate report cards with computed totals, averages, positions, and remarks.

## Goals

- GradingSystem CRUD (name, `isDefault`, `isCbc`), unique `(schoolId, name)` already in schema
- GradingScale CRUD per system (gradeName, min/max marks, points, remarks), unique `(gradingSystemId, gradeName)` already in schema
- ReportCard CRUD (student, term, classLevel, totalMarks, average, position, remarks, `publishedAt`), unique `(studentId, termId)`
- Automatic report card generation: compute total/average from `Mark` rows for the term's examinations, rank students within class/term for `position`
- Tenant isolation, granular RBAC, soft deletes, audit logging

## Non-goals

- PDF/print rendering of report cards (client phase)
- Parent-facing result portal (Phase 8)
- Marks entry (Slice 3 complete)
- CBC competency-level reporting beyond `isCbc` flag and grade names (future refinement)

## Constraints

- `GradingSystem`, `GradingScale`, `ReportCard` have **no `deletedAt`** — add with `@@index([schoolId, deletedAt])` where they have schoolId; GradingScale scoped via `gradingSystem.schoolId`.
- ReportCard unique `(studentId, termId)` must become a partial live-row index in `rls.sql` (quoted camelCase columns, consistent with prior slices).
- Only one default grading system per school: setting `isDefault=true` unsets others in the same transaction.
- Scale ranges must not overlap within a system; validate before write (409 `GRADING_SCALE_OVERLAP`).
- `Mark` grade computation currently uses the static `KENYA_GRADING_SYSTEM`; Slice 4 may add an optional `gradingSystemId` lookup path but must not break Slice 3 behavior (recommend: use default school system if present, else static).
- Report card generation: sum `marksObtained` across all marks in term's exams for student, average = total / count, position = rank within classLevel+term by average (dense ranking).
- `schoolId` from `req.schoolId`; all queries `deletedAt: null`.
- Every mutation + audit log in same `$transaction`.

## Approaches considered

1. **Three services (GradingSystem, GradingScale, ReportCard)** — chosen, consistent with Slice 3.
2. **One grading service + report card service** — simpler but conflates config with output; rejected.
3. **Generate report cards on demand (no stored model)** — loses remarks/publishedAt; rejected.

## Design

**Permissions (granular):** `grading_system:create/read/update/delete`, `grading_scale:create/read/update/delete`, `report_card:create/read/update/delete`, `report_card:generate`, `report_card:publish` (14). ADMIN all; ACADEMIC_LEAD all except delete; TEACHING report_card read + generate; BURSAR report_card read; PARENT/STUDENT none.

**DTOs** (`shared/src/dtos/grading.ts`): `CreateGradingSystemDto`, `UpdateGradingSystemDto`, `GradingSystemQueryDto`; `CreateGradingScaleDto`, `UpdateGradingScaleDto`; `CreateReportCardDto`, `UpdateReportCardDto`, `ReportCardQueryDto`, `GenerateReportCardsDto` (termId, classLevelId?).

**Services** under `server/src/modules/grading/`:
- `grading-system.service.ts` — CRUD + `setDefault` (unset others in tx), unique name → 409
- `grading-scale.service.ts` — CRUD, overlap validation → 409 `GRADING_SCALE_OVERLAP`
- `report-card.service.ts` — CRUD, `generate(schoolId, termId, classLevelId?)` computes totals/averages/positions in a transaction with audit logs; `publish(id)` sets `publishedAt`

**Routes** at `/api/v1/grading-systems`, `/api/v1/grading-scales`, `/api/v1/report-cards`; generate: `POST /report-cards/generate`; publish: `PATCH /report-cards/:id/publish`.

## Builder latitude

- Exact ranking tie policy (recommend dense ranking, ties share position)
- Whether generation replaces existing cards or upserts (recommend upsert by student+term)
- Exact decimal-to-number conversion in computed fields
