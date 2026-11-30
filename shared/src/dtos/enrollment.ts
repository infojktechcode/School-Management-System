import { z } from 'zod';
import { EnrollmentStatus } from '../types/index.js';

export const CreateEnrollmentDto = z.object({
  studentId: z.string().uuid(),
  classLevelId: z.string().uuid(),
  streamId: z.string().uuid().optional().nullable(),
  academicYearId: z.string().uuid(),
  termId: z.string().uuid().optional().nullable(),
  status: z.nativeEnum(EnrollmentStatus).default(EnrollmentStatus.ENROLLED),
});

export type CreateEnrollmentDto = z.infer<typeof CreateEnrollmentDto>;

export const UpdateEnrollmentDto = CreateEnrollmentDto.partial().omit({ studentId: true, academicYearId: true });
export type UpdateEnrollmentDto = z.infer<typeof UpdateEnrollmentDto>;

export const EnrollmentQueryDto = z.object({
  page: z.coerce.number().int().default(1),
  limit: z.coerce.number().int().default(20),
  studentId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  streamId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  status: z.nativeEnum(EnrollmentStatus).optional(),
});

export type EnrollmentQueryDto = z.infer<typeof EnrollmentQueryDto>;

export const PromoteStudentDto = z.object({
  studentId: z.string().uuid(),
  newClassLevelId: z.string().uuid(),
  newStreamId: z.string().uuid().optional().nullable(),
  newAcademicYearId: z.string().uuid(),
  newTermId: z.string().uuid().optional().nullable(),
  status: z.nativeEnum(EnrollmentStatus).default(EnrollmentStatus.PROMOTED),
});

export type PromoteStudentDto = z.infer<typeof PromoteStudentDto>;

export const TransferStudentDto = z.object({
  studentId: z.string().uuid(),
  newClassLevelId: z.string().uuid().optional(),
  newStreamId: z.string().uuid().optional().nullable(),
  newTermId: z.string().uuid().optional().nullable(),
});

export type TransferStudentDto = z.infer<typeof TransferStudentDto>;