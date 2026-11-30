import { z } from 'zod';
import { RelationshipType } from '../types/index.js';

export const CreateGuardianDto = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  relationship: z.nativeEnum(RelationshipType),
  phone: z.string().min(10).max(20),
  alternatePhone: z.string().max(20).optional().nullable(),
  email: z.string().email().max(200).optional().nullable(),
  nationalId: z.string().max(20).optional().nullable(),
  occupation: z.string().max(100).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  userId: z.string().uuid().optional().nullable(),
});

export type CreateGuardianDto = z.infer<typeof CreateGuardianDto>;

export const UpdateGuardianDto = CreateGuardianDto.partial();
export type UpdateGuardianDto = z.infer<typeof UpdateGuardianDto>;

export const GuardianQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  relationship: z.nativeEnum(RelationshipType).optional(),
});

export type GuardianQueryDto = z.infer<typeof GuardianQueryDto>;

export const LinkGuardianDto = z.object({
  studentId: z.string().uuid(),
  guardianId: z.string().uuid(),
  isPrimary: z.boolean().default(false),
});

export type LinkGuardianDto = z.infer<typeof LinkGuardianDto>;

export const UpdateLinkDto = z.object({
  isPrimary: z.boolean(),
});

export type UpdateLinkDto = z.infer<typeof UpdateLinkDto>;