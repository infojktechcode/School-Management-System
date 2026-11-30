import { z } from 'zod';

// ---------------------------------------------------------------------------
// Fee Category
// ---------------------------------------------------------------------------

export const CreateFeeCategoryDto = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  isMandatory: z.boolean().default(true),
});
export type CreateFeeCategoryDto = z.infer<typeof CreateFeeCategoryDto>;

export const UpdateFeeCategoryDto = CreateFeeCategoryDto.partial();
export type UpdateFeeCategoryDto = z.infer<typeof UpdateFeeCategoryDto>;

export const FeeCategoryQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  isMandatory: z.coerce.boolean().optional(),
});
export type FeeCategoryQueryDto = z.infer<typeof FeeCategoryQueryDto>;

// ---------------------------------------------------------------------------
// Fee Structure
// ---------------------------------------------------------------------------

const money = z.number().positive().multipleOf(0.01);
const nonNegativeMoney = z.number().nonnegative().multipleOf(0.01);

export const CreateFeeStructureDto = z.object({
  feeCategoryId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  termId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  amount: money,
});
export type CreateFeeStructureDto = z.infer<typeof CreateFeeStructureDto>;

export const UpdateFeeStructureDto = CreateFeeStructureDto.partial();
export type UpdateFeeStructureDto = z.infer<typeof UpdateFeeStructureDto>;

export const FeeStructureQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  academicYearId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  feeCategoryId: z.string().uuid().optional(),
});
export type FeeStructureQueryDto = z.infer<typeof FeeStructureQueryDto>;

// ---------------------------------------------------------------------------
// Student Invoice
// ---------------------------------------------------------------------------

export const INVOICE_STATUSES = [
  'UNPAID',
  'PARTIAL',
  'PAID',
  'OVERDUE',
  'CANCELLED',
] as const;
export type InvoiceStatusValue = (typeof INVOICE_STATUSES)[number];

export const CreateInvoiceDto = z.object({
  studentId: z.string().uuid(),
  termId: z.string().uuid(),
  invoiceNumber: z.string().min(1).max(50).optional(),
  totalAmount: money,
  paidAmount: nonNegativeMoney.default(0),
  dueDate: z.string().or(z.date()),
  notes: z.string().max(1000).optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
});
export type CreateInvoiceDto = z.infer<typeof CreateInvoiceDto>;

export const UpdateInvoiceDto = CreateInvoiceDto.partial();
export type UpdateInvoiceDto = z.infer<typeof UpdateInvoiceDto>;

export const InvoiceQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  studentId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  search: z.string().trim().max(200).optional(),
});
export type InvoiceQueryDto = z.infer<typeof InvoiceQueryDto>;

export const GenerateInvoicesDto = z.object({
  academicYearId: z.string().uuid(),
  termId: z.string().uuid(),
  classLevelId: z.string().uuid(),
});
export type GenerateInvoicesDto = z.infer<typeof GenerateInvoicesDto>;

// ---------------------------------------------------------------------------
// Invoice Item
// ---------------------------------------------------------------------------

export const CreateInvoiceItemDto = z.object({
  invoiceId: z.string().uuid(),
  feeCategoryId: z.string().uuid(),
  description: z.string().min(1).max(500),
  amount: money,
  quantity: z.number().int().min(1).default(1),
});
export type CreateInvoiceItemDto = z.infer<typeof CreateInvoiceItemDto>;

export const UpdateInvoiceItemDto = CreateInvoiceItemDto.partial();
export type UpdateInvoiceItemDto = z.infer<typeof UpdateInvoiceItemDto>;

export const InvoiceItemQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  invoiceId: z.string().uuid().optional(),
  feeCategoryId: z.string().uuid().optional(),
});
export type InvoiceItemQueryDto = z.infer<typeof InvoiceItemQueryDto>;
