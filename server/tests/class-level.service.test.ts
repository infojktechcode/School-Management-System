import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    classLevel: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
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
import { classLevelService } from '../src/modules/academic/class-level.service.js';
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

const baseClassLevel = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  name: 'Grade 1',
  code: 'G1',
  levelOrder: 1,
  section: 'Primary',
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

describe('ClassLevelService', () => {
  describe('findAll', () => {
    it('returns paginated class levels with default filters', async () => {
      const classLevels = [
        baseClassLevel,
        { ...baseClassLevel, id: uuid(), name: 'Grade 2', code: 'G2', levelOrder: 2 },
      ];
      mocks.mockPrisma.classLevel.findMany.mockResolvedValue(classLevels);
      mocks.mockPrisma.classLevel.count.mockResolvedValue(2);

      const result = await classLevelService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.classLevel.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
          skip: 0,
          take: 20,
          orderBy: { levelOrder: 'asc' },
        }),
      );
    });

    it('applies search filter on name and code', async () => {
      const classLevels = [baseClassLevel];
      mocks.mockPrisma.classLevel.findMany.mockResolvedValue(classLevels);
      mocks.mockPrisma.classLevel.count.mockResolvedValue(1);

      await classLevelService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20, search: 'Grade 1' });

      expect(mocks.mockPrisma.classLevel.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            OR: [
              { name: { contains: 'Grade 1', mode: 'insensitive' } },
              { code: { contains: 'Grade 1', mode: 'insensitive' } },
            ],
          },
        }),
      );
    });

    it('applies section filter', async () => {
      const classLevels = [baseClassLevel];
      mocks.mockPrisma.classLevel.findMany.mockResolvedValue(classLevels);
      mocks.mockPrisma.classLevel.count.mockResolvedValue(1);

      await classLevelService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20, section: 'Primary' });

      expect(mocks.mockPrisma.classLevel.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            section: 'Primary',
          },
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns class level when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);

      const result = await classLevelService.findById(TEST_SCHOOL_ID, baseClassLevel.id);

      expect(result).toEqual(baseClassLevel);
      expect(mocks.mockPrisma.classLevel.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseClassLevel.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
    });

    it('returns null for non-existent or wrong-school class level', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);

      const result = await classLevelService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted class level', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);

      const result = await classLevelService.findById(TEST_SCHOOL_ID, baseClassLevel.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a class level with valid data and writes audit log', async () => {
      const input = {
        name: 'Grade 3',
        code: 'G3',
        levelOrder: 3,
        section: 'Primary',
      };
      const created = { ...baseClassLevel, ...input, id: uuid() };

      // Call sequence: classLevel.findFirst (dup check) -> classLevel.create -> auditLog.create
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.classLevel.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await classLevelService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.name).toBe('Grade 3');
      expect(result.code).toBe('G3');
      expect(result.levelOrder).toBe(3);
      expect(result.schoolId).toBe(TEST_SCHOOL_ID);
      expect(mocks.mockPrisma.classLevel.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, code: 'G3' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'ClassLevel',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('normalizes name and code by trimming whitespace', async () => {
      const input = {
        name: '  Grade 3  ',
        code: '  G3  ',
        levelOrder: 3,
        section: 'Primary',
      };
      const created = { ...baseClassLevel, id: uuid(), name: 'Grade 3', code: 'G3' };

      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.classLevel.create.mockResolvedValue(created);

      const result = await classLevelService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.name).toBe('Grade 3');
      expect(result.code).toBe('G3');
    });

    it('rejects duplicate code in same school with 409 CLASS_LEVEL_DUPLICATE', async () => {
      const input = { name: 'Grade 1', code: 'G1', levelOrder: 1, section: 'Primary' };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel); // duplicate found

      await expect(classLevelService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'CLASS_LEVEL_DUPLICATE',
      });
      expect(mocks.mockPrisma.classLevel.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates class level fields and writes audit log', async () => {
      const existing = { ...baseClassLevel };
      const updated = { ...baseClassLevel, name: 'Grade 1 Updated', code: 'G1U' };

      // Call sequence: classLevel.findFirst (existing) -> classLevel.findFirst (dup check) -> classLevel.update -> auditLog.create
      mocks.mockPrisma.classLevel.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null); // duplicate check passes
      mocks.mockPrisma.classLevel.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await classLevelService.update(TEST_SCHOOL_ID, baseClassLevel.id, { name: 'Grade 1 Updated', code: 'G1U' }, TEST_ACTOR_ID);

      expect(result?.name).toBe('Grade 1 Updated');
      expect(result?.code).toBe('G1U');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'ClassLevel',
            before: expect.objectContaining({ name: 'Grade 1', code: 'G1' }),
            after: expect.objectContaining({ name: 'Grade 1 Updated', code: 'G1U' }),
          }),
        }),
      );
    });

    it('normalizes name and code to trimmed on update', async () => {
      const existing = { ...baseClassLevel };
      const updated = { ...baseClassLevel, name: 'Updated Name', code: 'UPD' };

      mocks.mockPrisma.classLevel.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.classLevel.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await classLevelService.update(TEST_SCHOOL_ID, baseClassLevel.id, { name: '  Updated Name  ', code: '  UPD  ' }, TEST_ACTOR_ID);
      expect(result?.name).toBe('Updated Name');
      expect(result?.code).toBe('UPD');
    });

    it('rejects duplicate code in same school on update with 409', async () => {
      const existing = { ...baseClassLevel };
      const duplicateLevel = { ...baseClassLevel, id: uuid(), code: 'G2' };

      mocks.mockPrisma.classLevel.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(duplicateLevel); // duplicate check fails

      await expect(classLevelService.update(TEST_SCHOOL_ID, baseClassLevel.id, { code: 'G2' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'CLASS_LEVEL_DUPLICATE' });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await classLevelService.update(TEST_SCHOOL_ID, baseClassLevel.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted class level', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await classLevelService.update(TEST_SCHOOL_ID, baseClassLevel.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('soft deletes class level and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseClassLevel, id: testId };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.classLevel.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await classLevelService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.classLevel.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'DELETE',
            entity: 'ClassLevel',
            entityId: testId,
            before: existing,
            after: undefined,
          }),
        }),
      );
    });

    it('returns false for non-existent or wrong-school class level', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);

      const result = await classLevelService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted class level', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);

      const result = await classLevelService.softDelete(TEST_SCHOOL_ID, baseClassLevel.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});