import { z } from 'zod';

export const EmploymentTypeEnum = z.enum(['PERMANENT', 'CONTRACT', 'PART_TIME', 'INTERN']);
export type EmploymentTypeEnum = z.infer<typeof EmploymentTypeEnum>;

export const CreateStaffDto = z.object({
  staffNumber: z.string().min(1).max(50),
  userId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  jobTitle: z.string().max(100).optional().nullable(),
  employmentType: EmploymentTypeEnum.default('PERMANENT'),
  dateJoined: z.string().or(z.date()).optional(),
  isActive: z.boolean().default(true),
});
export type CreateStaffDto = z.infer<typeof CreateStaffDto>;

export const UpdateStaffDto = CreateStaffDto.partial();
export type UpdateStaffDto = z.infer<typeof UpdateStaffDto>;

export const StaffQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  departmentId: z.string().uuid().optional(),
  employmentType: EmploymentTypeEnum.optional(),
  isActive: z.coerce.boolean().optional(),
});
export type StaffQueryDto = z.infer<typeof StaffQueryDto>;
