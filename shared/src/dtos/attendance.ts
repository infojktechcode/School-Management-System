import { z } from 'zod';

const attendanceStatus = z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'SICK']);

export const CreateAttendanceDto = z.object({
  studentId: z.string().uuid(),
  classLevelId: z.string().uuid(),
  termId: z.string().uuid(),
  date: z.union([z.string().date(), z.date()]),
  status: attendanceStatus,
  remarks: z.string().max(500).optional().nullable(),
});
export type CreateAttendanceDto = z.infer<typeof CreateAttendanceDto>;

export const BulkAttendanceDto = z.object({
  classLevelId: z.string().uuid(),
  termId: z.string().uuid(),
  date: z.union([z.string().date(), z.date()]),
  entries: z.array(z.object({
    studentId: z.string().uuid(),
    status: attendanceStatus,
    remarks: z.string().max(500).optional().nullable(),
  })).min(1).max(200),
});
export type BulkAttendanceDto = z.infer<typeof BulkAttendanceDto>;

export const UpdateAttendanceDto = z.object({
  status: attendanceStatus.optional(),
  remarks: z.string().max(500).optional().nullable(),
  classLevelId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
});
export type UpdateAttendanceDto = z.infer<typeof UpdateAttendanceDto>;

export const AttendanceQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  studentId: z.string().uuid().optional(),
  classLevelId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  status: attendanceStatus.optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type AttendanceQueryDto = z.infer<typeof AttendanceQueryDto>;