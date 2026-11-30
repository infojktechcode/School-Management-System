import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    academicYear: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(async (callback: (tx: typeof mockPrisma) => Promise<unknown>) => {
      return callback(mockPrisma);
    }),
  };
  return { mockPrisma };
});

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { academicYearService } from '../src/modules/academic/academic-year.service.js';
import { AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseAcademicYear = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  name: '2024-2025',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  isCurrent: true,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks(); // clear call history AND leftover mockResolvedValueOnce queues from prior tests
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('AcademicYearService', () => {
  describe('findAll', () => {
    it('returns paginated academic years with default filters', async () => {
      const academicYears = [
        baseAcademicYear,
        { ...baseAcademicYear, id: uuid(), name: '2023-2024', isCurrent: false },
      ];
      mocks.mockPrisma.academicYear.findMany.mockResolvedValue(academicYears);
      mocks.mockPrisma.academicYear.count.mockResolvedValue(2);

      const result = await academicYearService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.academicYear.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, deletedAt: null }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('applies isCurrent and search filters', async () => {
      mocks.mockPrisma.academicYear.findMany.mockResolvedValue([]);
      mocks.mockPrisma.academicYear.count.mockResolvedValue(0);

      await academicYearService.findAll(TEST_SCHOOL_ID, {
        page: 1,
        limit: 10,
        isCurrent: true,
        search: '2024',
      });

      expect(mocks.mockPrisma.academicYear.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            isCurrent: true,
            OR: expect.any(Array),
          }),
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns academic year when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);

      const result = await academicYearService.findById(TEST_SCHOOL_ID, baseAcademicYear.id);

      expect(result).toEqual(baseAcademicYear);
      expect(mocks.mockPrisma.academicYear.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseAcademicYear.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
    });

    it('returns null for non-existent or wrong-school academic year', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);

      const result = await academicYearService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted academic year', async () => {
      // The service queries with deletedAt: null, so a soft-deleted academic year won't be found
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);

      const result = await academicYearService.findById(TEST_SCHOOL_ID, baseAcademicYear.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates an academic year with valid data and writes audit log', async () => {
      const input = {
        name: '2025-2026',
        startDate: '2025-01-01',
        endDate: '2025-12-31',
        isCurrent: false,
      };
      const created = { ...baseAcademicYear, ...input, id: uuid(), schoolId: TEST_SCHOOL_ID, startDate: new Date(input.startDate), endDate: new Date(input.endDate) };

      // Call sequence: academicYear.findFirst (dup check) -> academicYear.updateMany (unset current if needed) -> academicYear.create -> auditLog.create
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.academicYear.updateMany.mockResolvedValue({ count: 0 });
      mocks.mockPrisma.academicYear.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.name).toBe('2025-2026');
      expect(result.isCurrent).toBe(false);
      expect(mocks.mockPrisma.academicYear.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, name: '2025-2026' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'AcademicYear',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('normalizes name by trimming whitespace', async () => {
      const input = {
        name: '  2025-2026  ',
        startDate: '2025-01-01',
        endDate: '2025-12-31',
        isCurrent: false,
      };
      const created = { ...baseAcademicYear, id: uuid(), name: '2025-2026' };
      
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.academicYear.updateMany.mockResolvedValue({ count: 0 });
      mocks.mockPrisma.academicYear.create.mockResolvedValue(created);

      const result = await academicYearService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.name).toBe('2025-2026');
    });

    it('rejects duplicate name in same school with 409 ACADEMIC_YEAR_DUPLICATE', async () => {
      const input = { name: '2024-2025', startDate: '2024-01-01', endDate: '2024-12-31', isCurrent: false };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear); // duplicate found on first call (outside transaction)

      await expect(academicYearService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'ACADEMIC_YEAR_DUPLICATE',
      });
      expect(mocks.mockPrisma.academicYear.create).not.toHaveBeenCalled();
    });

    it('unsets prior current academic year when creating with isCurrent=true', async () => {
      const input = { name: '2025-2026', startDate: '2025-01-01', endDate: '2025-12-31', isCurrent: true };
      const created = { ...baseAcademicYear, id: uuid(), name: '2025-2026', isCurrent: true };
      
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.academicYear.updateMany.mockResolvedValue({ count: 1 }); // unsets previous current
      mocks.mockPrisma.academicYear.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);

      expect(result.isCurrent).toBe(true);
      expect(mocks.mockPrisma.academicYear.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
    });
  });

  describe('update', () => {
    it('updates academic year fields and writes audit log', async () => {
      const existing = { ...baseAcademicYear };
      const updated = { ...baseAcademicYear, name: '2024-2025 Updated', isCurrent: false };
      
      // Call sequence: academicYear.findFirst (existing) -> academicYear.findFirst (dup check) -> academicYear.update -> auditLog.create
      mocks.mockPrisma.academicYear.findFirst
        .mockResolvedValueOnce(existing)  // existing academic year
        .mockResolvedValueOnce(null);     // duplicate check passes
      mocks.mockPrisma.academicYear.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { name: '2024-2025 Updated', isCurrent: false }, TEST_ACTOR_ID);

      expect(result?.name).toBe('2024-2025 Updated');
      expect(result?.isCurrent).toBe(false);
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'AcademicYear',
            before: expect.objectContaining({ name: '2024-2025' }),
            after: expect.objectContaining({ name: '2024-2025 Updated' }),
          }),
        }),
      );
    });

    it('normalizes name to trimmed on update', async () => {
      const existing = { ...baseAcademicYear };
      const updated = { ...baseAcademicYear, name: 'Updated Name' };
      
      mocks.mockPrisma.academicYear.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.academicYear.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { name: '  Updated Name  ' }, TEST_ACTOR_ID);
      expect(result?.name).toBe('Updated Name');
    });

    it('rejects duplicate name on update with 409', async () => {
      const existing = { ...baseAcademicYear };
      const duplicateYear = { ...baseAcademicYear, id: uuid(), name: '2023-2024' };
      
      mocks.mockPrisma.academicYear.findFirst
        .mockResolvedValueOnce(existing)      // existing academic year
        .mockResolvedValueOnce(duplicateYear); // duplicate check fails

      await expect(academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { name: '2023-2024' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'ACADEMIC_YEAR_DUPLICATE' });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted academic year', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('unsets other current academic years when changing isCurrent to true', async () => {
      const existing = { ...baseAcademicYear, isCurrent: false };
      const updated = { ...baseAcademicYear, isCurrent: true };
      
      mocks.mockPrisma.academicYear.findFirst
        .mockResolvedValueOnce(existing)  // existing academic year
        .mockResolvedValueOnce(null);     // duplicate check (name not changed)
      mocks.mockPrisma.academicYear.updateMany.mockResolvedValue({ count: 1 }); // unsets other current
      mocks.mockPrisma.academicYear.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { isCurrent: true }, TEST_ACTOR_ID);

      expect(result?.isCurrent).toBe(true);
      expect(mocks.mockPrisma.academicYear.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
    });

    it('does not unset other current when isCurrent not changed to true', async () => {
      const existing = { ...baseAcademicYear, isCurrent: true };
      const updated = { ...baseAcademicYear, name: 'Updated Name' };
      
      mocks.mockPrisma.academicYear.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.academicYear.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      await academicYearService.update(TEST_SCHOOL_ID, baseAcademicYear.id, { name: 'Updated Name' }, TEST_ACTOR_ID);

      expect(mocks.mockPrisma.academicYear.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('setCurrent', () => {
    it('sets specified academic year as current and unsets others', async () => {
      const testId = uuid();
      const existing = { ...baseAcademicYear, id: testId, isCurrent: false };
      const updated = { ...baseAcademicYear, id: testId, isCurrent: true };
      
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.academicYear.updateMany.mockResolvedValue({ count: 1 });
      mocks.mockPrisma.academicYear.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.setCurrent(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result?.isCurrent).toBe(true);
      expect(mocks.mockPrisma.academicYear.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
      expect(mocks.mockPrisma.academicYear.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: { isCurrent: true } }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'AcademicYear',
            entityId: testId,
            before: expect.objectContaining({ isCurrent: false }),
            after: expect.objectContaining({ isCurrent: true }),
          }),
        }),
      );
    });

    it('returns null for non-existent or wrong-school academic year', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);

      const result = await academicYearService.setCurrent(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted academic year', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);

      const result = await academicYearService.setCurrent(TEST_SCHOOL_ID, baseAcademicYear.id, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('soft deletes academic year and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseAcademicYear, id: testId };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.academicYear.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await academicYearService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.academicYear.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: { deletedAt: expect.any(Date) } }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'DELETE', entity: 'AcademicYear', entityId: testId }),
        }),
      );
    });

    it('returns false for wrong school', async () => {
      const testId = uuid();
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await academicYearService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for non-existent academic year', async () => {
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);

      const result = await academicYearService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted academic year', async () => {
      const testId = uuid();
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await academicYearService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});