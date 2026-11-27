import { z } from 'zod';

export const CreateTimetableDto = z.object({
  name: z.string().max(100).optional(),
  academicYearId: z.string().uuid(),
  termId: z.string().uuid(),
  classLevelId: z.string().uuid().optional(),
  streamId: z.string().uuid().optional(),
});
export type CreateTimetableDto = z.infer<typeof CreateTimetableDto>;

export const UpdateTimetableDto = CreateTimetableDto.partial();
export type UpdateTimetableDto = z.infer<typeof UpdateTimetableDto>;

export const TimetableQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  academicYearId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  streamId: z.string().uuid().optional(),
});
export type TimetableQueryDto = z.infer<typeof TimetableQueryDto>;

export const CreateTimetableEntryDto = z.object({
  timetableId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6), // 0=Sunday, 6=Saturday
  period: z.number().int().min(1).max(20),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/), // HH:MM
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  subjectId: z.string().uuid(),
  teacherId: z.string().uuid().optional().nullable(),
  room: z.string().max(50).optional().nullable(),
});
export type CreateTimetableEntryDto = z.infer<typeof CreateTimetableEntryDto>;

export const UpdateTimetableEntryDto = CreateTimetableEntryDto.partial().omit({ timetableId: true });
export type UpdateTimetableEntryDto = z.infer<typeof UpdateTimetableEntryDto>;

export const TimetableEntryQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  timetableId: z.string().uuid().optional(),
  dayOfWeek: z.coerce.number().int().min(0).max(6).optional(),
  subjectId: z.string().uuid().optional(),
  teacherId: z.string().uuid().optional(),
});
export type TimetableEntryQueryDto = z.infer<typeof TimetableEntryQueryDto>;