import { z } from 'zod';
import { Gender, StudentStatus } from '../types/index.js';

export const CreateStudentDto = z.object({
  firstName: z.string().min(1),
  middleName: z.string().optional(),
  lastName: z.string().min(1),
  admissionNumber: z.string().min(1),
  dateOfBirth: z.string().or(z.date()),
  gender: z.nativeEnum(Gender),
  photoUrl: z.string().url().optional().nullable(),
  medicalNotes: z.string().optional().nullable(),
  campusId: z.string().uuid().optional().nullable(),
});

export type CreateStudentDto = z.infer<typeof CreateStudentDto>;

export const UpdateStudentDto = CreateStudentDto.partial();
export type UpdateStudentDto = z.infer<typeof UpdateStudentDto>;

export const StudentQueryDto = z.object({
  page: z.coerce.number().int().default(1),
  limit: z.coerce.number().int().default(20),
  search: z.string().optional(),
  status: z.nativeEnum(StudentStatus).optional(),
  classLevelId: z.string().uuid().optional(),
  gender: z.nativeEnum(Gender).optional(),
});

export type StudentQueryDto = z.infer<typeof StudentQueryDto>;
