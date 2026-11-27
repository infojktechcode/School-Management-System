import { z } from 'zod';

const date = z.union([z.string().date(), z.date()]);
const examType = z.enum(['CAT', 'MID_TERM', 'END_TERM', 'MOCK', 'NATIONAL']);

export const CreateExaminationDto = z.object({
  name: z.string().min(1).max(120),
  examType,
  academicYearId: z.string().uuid(),
  termId: z.string().uuid(),
  startDate: date,
  endDate: date,
});
export type CreateExaminationDto = z.infer<typeof CreateExaminationDto>;

export const UpdateExaminationDto = CreateExaminationDto.partial().extend({
  isPublished: z.boolean().optional(),
});
export type UpdateExaminationDto = z.infer<typeof UpdateExaminationDto>;

export const ExaminationQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  academicYearId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  examType: examType.optional(),
  isPublished: z.union([
    z.boolean(),
    z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1'),
  ]).optional(),
});
export type ExaminationQueryDto = z.infer<typeof ExaminationQueryDto>;

export const ExaminationSubjectQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  examinationId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
});
export type ExaminationSubjectQueryDto = z.infer<typeof ExaminationSubjectQueryDto>;

export const CreateExaminationSubjectDto = z.object({
  examinationId: z.string().uuid(),
  subjectId: z.string().uuid(),
  maxMarks: z.number().int().positive().max(1000).default(100),
  passMarks: z.number().int().min(0).default(40),
  examDate: date.optional().nullable(),
});
export type CreateExaminationSubjectDto = z.infer<typeof CreateExaminationSubjectDto>;

export const UpdateExaminationSubjectDto = CreateExaminationSubjectDto.partial().omit({ examinationId: true, subjectId: true });
export type UpdateExaminationSubjectDto = z.infer<typeof UpdateExaminationSubjectDto>;

export const CreateMarkDto = z.object({
  examinationId: z.string().uuid(),
  studentId: z.string().uuid(),
  subjectId: z.string().uuid(),
  marksObtained: z.number().min(0),
  maxMarks: z.number().positive().max(1000).default(100),
  remarks: z.string().max(500).optional().nullable(),
});
export type CreateMarkDto = z.infer<typeof CreateMarkDto>;

export const BulkMarkDto = z.object({
  examinationId: z.string().uuid(),
  subjectId: z.string().uuid(),
  maxMarks: z.number().positive().max(1000).default(100),
  entries: z.array(z.object({
    studentId: z.string().uuid(),
    marksObtained: z.number().min(0),
    remarks: z.string().max(500).optional().nullable(),
  })).min(1).max(200),
});
export type BulkMarkDto = z.infer<typeof BulkMarkDto>;

export const UpdateMarkDto = z.object({
  marksObtained: z.number().min(0).optional(),
  maxMarks: z.number().positive().max(1000).optional(),
  remarks: z.string().max(500).optional().nullable(),
});
export type UpdateMarkDto = z.infer<typeof UpdateMarkDto>;

export const MarkQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  examinationId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
});
export type MarkQueryDto = z.infer<typeof MarkQueryDto>;
