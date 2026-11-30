import { z } from 'zod';

const date = z.union([z.string().datetime(), z.string().date(), z.date()]);

export const CreateGradingSystemDto = z.object({
  name: z.string().min(1).max(100),
  isDefault: z.boolean().optional(),
  isCbc: z.boolean().optional(),
});
export type CreateGradingSystemDto = z.infer<typeof CreateGradingSystemDto>;

export const UpdateGradingSystemDto = CreateGradingSystemDto.partial();
export type UpdateGradingSystemDto = z.infer<typeof UpdateGradingSystemDto>;

export const GradingSystemQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  isCbc: z.union([
    z.boolean(),
    z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1'),
  ]).optional(),
});
export type GradingSystemQueryDto = z.infer<typeof GradingSystemQueryDto>;

export const CreateGradingScaleDto = z.object({
  gradingSystemId: z.string().uuid(),
  gradeName: z.string().min(1).max(10),
  minMarks: z.number().min(0),
  maxMarks: z.number().min(0),
  points: z.number().int().min(0),
  remarks: z.string().max(100).optional().nullable(),
});
export type CreateGradingScaleDto = z.infer<typeof CreateGradingScaleDto>;

export const UpdateGradingScaleDto = CreateGradingScaleDto.partial().omit({ gradingSystemId: true });
export type UpdateGradingScaleDto = z.infer<typeof UpdateGradingScaleDto>;

export const GradingScaleQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  gradingSystemId: z.string().uuid().optional(),
});
export type GradingScaleQueryDto = z.infer<typeof GradingScaleQueryDto>;

export const CreateReportCardDto = z.object({
  studentId: z.string().uuid(),
  termId: z.string().uuid(),
  classLevelId: z.string().uuid().optional().nullable(),
  totalMarks: z.number().min(0).optional(),
  average: z.number().min(0).optional(),
  position: z.number().int().min(1).optional(),
  teacherRemarks: z.string().max(1000).optional().nullable(),
  principalRemarks: z.string().max(1000).optional().nullable(),
});
export type CreateReportCardDto = z.infer<typeof CreateReportCardDto>;

export const UpdateReportCardDto = CreateReportCardDto.partial().omit({ studentId: true, termId: true });
export type UpdateReportCardDto = z.infer<typeof UpdateReportCardDto>;

export const ReportCardQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  studentId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
});
export type ReportCardQueryDto = z.infer<typeof ReportCardQueryDto>;

export const GenerateReportCardsDto = z.object({
  termId: z.string().uuid(),
  classLevelId: z.string().uuid().optional(),
});
export type GenerateReportCardsDto = z.infer<typeof GenerateReportCardsDto>;

export const PublishReportCardDto = z.object({
  publishedAt: date.optional(),
});
export type PublishReportCardDto = z.infer<typeof PublishReportCardDto>;