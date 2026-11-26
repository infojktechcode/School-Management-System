import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    guardian: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    student: {
      findFirst: vi.fn(),
    },
    studentGuardian: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      upsert: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(async (callback: (tx: any) => Promise<unknown>) => {
      return callback(mockPrisma);
    }),
  };
  return { mockPrisma };
});

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { describe, it, expect, beforeEach } from 'vitest';
import { guardianService } from '../src/modules/guardians/guardian.service.js';
import { RelationshipType, AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '11111111-1111-1111-1111-111111111111';
const TEST_ACTOR_ID = '22222222-2222-2222-2222-222222222222';
const TEST_GUARDIAN_ID = '33333333-3333-3333-3333-333333333333';
const TEST_STUDENT_ID = '44444444-4444-4444-4444-444444444444';
const TEST_IP = '127.0.0.1';

const mockGuardian = {
  id: TEST_GUARDIAN_ID,
  schoolId: TEST_SCHOOL_ID,
  userId: null,
  firstName: 'John',
  lastName: 'Doe',
  relationship: RelationshipType.FATHER,
  phone: '+254700000001',
  alternatePhone: null,
  email: 'john.doe@example.com',
  nationalId: '12345678',
  occupation: 'Engineer',
  address: '123 Main St, Nairobi',
  createdAt: new Date('2024-01-15'),
  updatedAt: new Date('2024-01-15'),
  deletedAt: null,
};

const mockStudent = {
  id: TEST_STUDENT_ID,
  schoolId: TEST_SCHOOL_ID,
  admissionNumber: 'ADM001',
  firstName: 'Jane',
  lastName: 'Doe',
  classLevelId: null,
  status: 'ACTIVE',
  deletedAt: null,
};

describe('GuardianService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('findAll', () => {
    it('returns paginated guardians', async () => {
      mocks.mockPrisma.guardian.findMany.mockResolvedValue([mockGuardian]);
      mocks.mockPrisma.guardian.count.mockResolvedValue(1);

      const result = await guardianService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
      expect(mocks.mockPrisma.guardian.findMany).toHaveBeenCalled();
    });

    it('filters by relationship', async () => {
      mocks.mockPrisma.guardian.findMany.mockResolvedValue([]);
      mocks.mockPrisma.guardian.count.mockResolvedValue(0);

      await guardianService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20, relationship: RelationshipType.MOTHER });

      expect(mocks.mockPrisma.guardian.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ relationship: RelationshipType.MOTHER }),
        })
      );
    });

    it('searches across fields', async () => {
      mocks.mockPrisma.guardian.findMany.mockResolvedValue([]);
      mocks.mockPrisma.guardian.count.mockResolvedValue(0);

      await guardianService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20, search: 'john' });

      expect(mocks.mockPrisma.guardian.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ firstName: expect.any(Object) }),
            ]),
          }),
        })
      );
    });
  });

  describe('findById', () => {
    it('returns guardian', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      const result = await guardianService.findById(TEST_SCHOOL_ID, TEST_GUARDIAN_ID);
      expect(result).toEqual(mockGuardian);
    });

    it('returns null when not found', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(null);
      const result = await guardianService.findById(TEST_SCHOOL_ID, 'non-existent');
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates guardian and writes audit log', async () => {
      const input = {
        firstName: 'Jane',
        lastName: 'Smith',
        relationship: RelationshipType.MOTHER,
        phone: '+254700000002',
        email: 'jane@example.com',
      };
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.guardian.create.mockResolvedValue({ ...mockGuardian, ...input, id: 'new-id' });

      const result = await guardianService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, TEST_IP);

      expect(result.firstName).toBe('Jane');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('throws 409 when userId already linked', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      await expect(guardianService.create(TEST_SCHOOL_ID, { firstName: 'a', lastName: 'b', relationship: 'MOTHER' as any, phone: '1', userId: 'user-123' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('update', () => {
    it('updates guardian and writes audit log', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      mocks.mockPrisma.guardian.update.mockResolvedValue({ ...mockGuardian, phone: 'new' });

      const result = await guardianService.update(TEST_SCHOOL_ID, TEST_GUARDIAN_ID, { phone: 'new' }, TEST_ACTOR_ID, TEST_IP);

      expect(result?.phone).toBe('new');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('returns null when not found', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(null);
      const result = await guardianService.update(TEST_SCHOOL_ID, 'non-existent', { phone: '123' }, TEST_ACTOR_ID, TEST_IP);
      expect(result).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('soft deletes guardian', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      const result = await guardianService.softDelete(TEST_SCHOOL_ID, TEST_GUARDIAN_ID, TEST_ACTOR_ID, TEST_IP);
      expect(result).toBe(true);
      expect(mocks.mockPrisma.guardian.update).toHaveBeenCalled();
    });

    it('returns false when not found', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(null);
      const result = await guardianService.softDelete(TEST_SCHOOL_ID, 'non-existent', TEST_ACTOR_ID, TEST_IP);
      expect(result).toBe(false);
    });
  });

  describe('linkStudent', () => {
    it('links guardian to student', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      mocks.mockPrisma.studentGuardian.upsert.mockResolvedValue({ id: 'link-id', studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID, isPrimary: true });

      const result = await guardianService.linkStudent(TEST_SCHOOL_ID, { studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID, isPrimary: true }, TEST_ACTOR_ID, TEST_IP);

      expect(result).toEqual({ id: 'link-id', studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID, isPrimary: true });
      expect(mocks.mockPrisma.studentGuardian.updateMany).toHaveBeenCalled();
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('throws 404 when student not found', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null);
      await expect(guardianService.linkStudent(TEST_SCHOOL_ID, { studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID }, TEST_ACTOR_ID, TEST_IP))
        .rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws 404 when guardian not found', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(null);
      await expect(guardianService.linkStudent(TEST_SCHOOL_ID, { studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID }, TEST_ACTOR_ID, TEST_IP))
        .rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('unlinkStudent', () => {
    it('unlinks guardian', async () => {
      mocks.mockPrisma.studentGuardian.findUnique.mockResolvedValue({ id: 'link-id', studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID });
      mocks.mockPrisma.student.findFirst.mockResolvedValue(mockStudent);

      const result = await guardianService.unlinkStudent(TEST_SCHOOL_ID, TEST_STUDENT_ID, TEST_GUARDIAN_ID, TEST_ACTOR_ID, TEST_IP);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.studentGuardian.delete).toHaveBeenCalled();
    });

    it('returns false when link not found', async () => {
      mocks.mockPrisma.studentGuardian.findUnique.mockResolvedValue(null);
      const result = await guardianService.unlinkStudent(TEST_SCHOOL_ID, TEST_STUDENT_ID, TEST_GUARDIAN_ID, TEST_ACTOR_ID, TEST_IP);
      expect(result).toBe(false);
    });

    it('returns false when student not in school', async () => {
      mocks.mockPrisma.studentGuardian.findUnique.mockResolvedValue({ id: 'link-id', studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID });
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null);
      const result = await guardianService.unlinkStudent(TEST_SCHOOL_ID, TEST_STUDENT_ID, TEST_GUARDIAN_ID, TEST_ACTOR_ID, TEST_IP);
      expect(result).toBe(false);
    });
  });

  describe('setPrimary', () => {
    it('sets primary guardian', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      mocks.mockPrisma.studentGuardian.findUnique.mockResolvedValue({ id: 'link-id', studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID, isPrimary: false });
      mocks.mockPrisma.studentGuardian.update.mockResolvedValue({ id: 'link-id', studentId: TEST_STUDENT_ID, guardianId: TEST_GUARDIAN_ID, isPrimary: true });

      const result = await guardianService.setPrimary(TEST_SCHOOL_ID, TEST_STUDENT_ID, TEST_GUARDIAN_ID, TEST_ACTOR_ID, TEST_IP);

      expect(result.isPrimary).toBe(true);
      expect(mocks.mockPrisma.studentGuardian.updateMany).toHaveBeenCalled();
    });

    it('throws 404 when link not found', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      mocks.mockPrisma.studentGuardian.findUnique.mockResolvedValue(null);
      await expect(guardianService.setPrimary(TEST_SCHOOL_ID, TEST_STUDENT_ID, TEST_GUARDIAN_ID, TEST_ACTOR_ID, TEST_IP))
        .rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('getStudentGuardians', () => {
    it('returns guardians', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mocks.mockPrisma.studentGuardian.findMany.mockResolvedValue([{ ...mockGuardian, guardian: mockGuardian }]);

      const result = await guardianService.getStudentGuardians(TEST_SCHOOL_ID, TEST_STUDENT_ID);
      expect(result).toHaveLength(1);
      expect(mocks.mockPrisma.studentGuardian.findMany).toHaveBeenCalled();
    });

    it('returns empty array when student not found', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null);
      const result = await guardianService.getStudentGuardians(TEST_SCHOOL_ID, 'non-existent');
      expect(result).toEqual([]);
    });
  });

  describe('getGuardianStudents', () => {
    it('returns students', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(mockGuardian);
      mocks.mockPrisma.studentGuardian.findMany.mockResolvedValue([{ ...mockStudent, student: mockStudent }]);

      const result = await guardianService.getGuardianStudents(TEST_SCHOOL_ID, TEST_GUARDIAN_ID);
      expect(result).toHaveLength(1);
      expect(mocks.mockPrisma.studentGuardian.findMany).toHaveBeenCalled();
    });

    it('returns empty array when guardian not found', async () => {
      mocks.mockPrisma.guardian.findFirst.mockResolvedValue(null);
      const result = await guardianService.getGuardianStudents(TEST_SCHOOL_ID, 'non-existent');
      expect(result).toEqual([]);
    });
  });
});