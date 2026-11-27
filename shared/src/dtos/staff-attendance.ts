import { z } from 'zod';

const status = z.enum(['PRESENT', 'ABSENT', 'LATE', 'ON_LEAVE']);
const time = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);

export const CreateStaffAttendanceDto = z.object({
  staffId: z.string().uuid(),
  date: z.union([z.string().date(), z.date()]),
  clockIn: time.optional().nullable(),
  clockOut: time.optional().nullable(),
  status: status.default('PRESENT'),
  notes: z.string().max(500).optional().nullable(),
});
export type CreateStaffAttendanceDto = z.infer<typeof CreateStaffAttendanceDto>;

export const BulkStaffAttendanceDto = z.object({
  date: z.union([z.string().date(), z.date()]),
  entries: z.array(z.object({
    staffId: z.string().uuid(),
    clockIn: time.optional().nullable(),
    clockOut: time.optional().nullable(),
    status: status.optional(),
    notes: z.string().max(500).optional().nullable(),
  })).min(1).max(200),
});
export type BulkStaffAttendanceDto = z.infer<typeof BulkStaffAttendanceDto>;

export const UpdateStaffAttendanceDto = z.object({
  clockIn: time.optional().nullable(),
  clockOut: time.optional().nullable(),
  status: status.optional(),
  notes: z.string().max(500).optional().nullable(),
});
export type UpdateStaffAttendanceDto = z.infer<typeof UpdateStaffAttendanceDto>;

export const StaffAttendanceQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  staffId: z.string().uuid().optional(),
  status: status.optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type StaffAttendanceQueryDto = z.infer<typeof StaffAttendanceQueryDto>;