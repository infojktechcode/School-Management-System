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

export const CreateTermDto = z.object({
  name: z.string().min(1).max(100),
  startDate: z.string().or(z.date()),
  endDate: z.string().or(z.date()),
  academicYearId: z.string().uuid(),
  isCurrent: z.boolean().default(false),
});
export type CreateTermDto = z.infer<typeof CreateTermDto>;

export const UpdateTermDto = CreateTermDto.partial();
export type UpdateTermDto = z.infer<typeof UpdateTermDto>;

export const TermQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  academicYearId: z.string().uuid().optional(),
  isCurrent: z.coerce.boolean().optional(),
});
export type TermQueryDto = z.infer<typeof TermQueryDto>;

export const CreateClassLevelDto = z.object({
  name: z.string().min(1).max(100),
  code: z.string().min(1).max(20),
  levelOrder: z.number().int().min(0),
  section: z.string().optional(),
});
export type CreateClassLevelDto = z.infer<typeof CreateClassLevelDto>;

export const UpdateClassLevelDto = CreateClassLevelDto.partial();
export type UpdateClassLevelDto = z.infer<typeof UpdateClassLevelDto>;

export const ClassLevelQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  section: z.string().optional(),
});
export type ClassLevelQueryDto = z.infer<typeof ClassLevelQueryDto>;

export const CreateStreamDto = z.object({
  name: z.string().min(1).max(100),
  code: z.string().min(1).max(20),
  capacity: z.number().int().min(1).default(40),
  classLevelId: z.string().uuid(),
  classTeacherId: z.string().uuid().optional().nullable(),
});
export type CreateStreamDto = z.infer<typeof CreateStreamDto>;

export const UpdateStreamDto = CreateStreamDto.partial();
export type UpdateStreamDto = z.infer<typeof UpdateStreamDto>;

export const StreamQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  classLevelId: z.string().uuid().optional(),
  classTeacherId: z.string().uuid().optional(),
});
export type StreamQueryDto = z.infer<typeof StreamQueryDto>;