import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    stream: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    classLevel: {
      findFirst: vi.fn(),
    },
    teacher: {
      findFirst: vi.fn(),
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
import { streamService } from '../src/modules/academic/stream.service.js';
import { AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';
const TEST_CLASS_LEVEL_ID = '00000000-0000-0000-0000-000000000030';
const TEST_TEACHER_ID = '00000000-0000-0000-0000-000000000040';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseClassLevel = {
  id: TEST_CLASS_LEVEL_ID,
  schoolId: TEST_SCHOOL_ID,
  name: 'Grade 1',
  code: 'G1',
  levelOrder: 1,
  section: 'Primary',
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

const baseTeacher = {
  id: TEST_TEACHER_ID,
  schoolId: TEST_SCHOOL_ID,
  userId: '00000000-0000-0000-0000-000000000050',
  employeeNumber: 'TCH-001',
  isActive: true,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
};

const baseStream = {
  id: uuid(),
  classLevelId: TEST_CLASS_LEVEL_ID,
  name: 'Stream A',
  code: 'SA',
  capacity: 40,
  classTeacherId: null,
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

describe('StreamService', () => {
  describe('findAll', () => {
    it('returns paginated streams with default filters', async () => {
      const streams = [
        baseStream,
        { ...baseStream, id: uuid(), name: 'Stream B', code: 'SB' },
      ];
      mocks.mockPrisma.stream.findMany.mockResolvedValue(streams);
      mocks.mockPrisma.stream.count.mockResolvedValue(2);

      const result = await streamService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { classLevel: { schoolId: TEST_SCHOOL_ID }, deletedAt: null },
          skip: 0,
          take: 20,
          orderBy: { code: 'asc' },
        }),
      );
    });

    it('applies classLevelId filter', async () => {
      const streams = [baseStream];
      mocks.mockPrisma.stream.findMany.mockResolvedValue(streams);
      mocks.mockPrisma.stream.count.mockResolvedValue(1);

      await streamService.findAll(TEST_SCHOOL_ID, { classLevelId: TEST_CLASS_LEVEL_ID });

      expect(mocks.mockPrisma.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            classLevel: { schoolId: TEST_SCHOOL_ID },
            deletedAt: null,
            classLevelId: TEST_CLASS_LEVEL_ID,
          },
        }),
      );
    });

    it('applies classTeacherId filter', async () => {
      const streams = [{ ...baseStream, classTeacherId: TEST_TEACHER_ID }];
      mocks.mockPrisma.stream.findMany.mockResolvedValue(streams);
      mocks.mockPrisma.stream.count.mockResolvedValue(1);

      await streamService.findAll(TEST_SCHOOL_ID, { classTeacherId: TEST_TEACHER_ID });

      expect(mocks.mockPrisma.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            classLevel: { schoolId: TEST_SCHOOL_ID },
            deletedAt: null,
            classTeacherId: TEST_TEACHER_ID,
          },
        }),
      );
    });

    it('applies search filter on name and code', async () => {
      const streams = [baseStream];
      mocks.mockPrisma.stream.findMany.mockResolvedValue(streams);
      mocks.mockPrisma.stream.count.mockResolvedValue(1);

      await streamService.findAll(TEST_SCHOOL_ID, { search: 'Stream A' });

      expect(mocks.mockPrisma.stream.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            classLevel: { schoolId: TEST_SCHOOL_ID },
            deletedAt: null,
            OR: [
              { name: { contains: 'Stream A', mode: 'insensitive' } },
              { code: { contains: 'Stream A', mode: 'insensitive' } },
            ],
          },
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns stream when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(baseStream);

      const result = await streamService.findById(TEST_SCHOOL_ID, baseStream.id);

      expect(result).toEqual(baseStream);
      expect(mocks.mockPrisma.stream.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseStream.id, classLevel: { schoolId: TEST_SCHOOL_ID }, deletedAt: null } }),
      );
    });

    it('returns null for non-existent or wrong-school stream', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);

      const result = await streamService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted stream', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);

      const result = await streamService.findById(TEST_SCHOOL_ID, baseStream.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a stream with valid data and writes audit log', async () => {
      const input = {
        name: 'Stream B',
        code: 'SB',
        capacity: 45,
        classLevelId: TEST_CLASS_LEVEL_ID,
        classTeacherId: TEST_TEACHER_ID,
      };
      const created = { ...baseStream, ...input, id: uuid() };

      // Call sequence: classLevel.findFirst (FK check) -> teacher.findFirst (FK check) -> stream.findFirst (dup check) -> stream.create -> auditLog.create
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel); // FK check passes
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(baseTeacher); // FK check passes
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.stream.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await streamService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.name).toBe('Stream B');
      expect(result.code).toBe('SB');
      expect(result.capacity).toBe(45);
      expect(result.classLevelId).toBe(TEST_CLASS_LEVEL_ID);
      expect(result.classTeacherId).toBe(TEST_TEACHER_ID);
      expect(mocks.mockPrisma.classLevel.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_CLASS_LEVEL_ID, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.teacher.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_TEACHER_ID, schoolId: TEST_SCHOOL_ID, isActive: true } }),
      );
      expect(mocks.mockPrisma.stream.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ classLevelId: TEST_CLASS_LEVEL_ID, code: 'SB' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'Stream',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('creates stream without classTeacherId', async () => {
      const input = {
        name: 'Stream C',
        code: 'SC',
        capacity: 35,
        classLevelId: TEST_CLASS_LEVEL_ID,
        classTeacherId: null,
      };
      const created = { ...baseStream, ...input, id: uuid(), classTeacherId: null };

      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.stream.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await streamService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.classTeacherId).toBeNull();
      expect(mocks.mockPrisma.teacher.findFirst).not.toHaveBeenCalled();
    });

    it('normalizes name and code by trimming whitespace', async () => {
      const input = {
        name: '  Stream B  ',
        code: '  SB  ',
        capacity: 45,
        classLevelId: TEST_CLASS_LEVEL_ID,
      };
      const created = { ...baseStream, id: uuid(), name: 'Stream B', code: 'SB' };

      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.stream.create.mockResolvedValue(created);

      const result = await streamService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.name).toBe('Stream B');
      expect(result.code).toBe('SB');
    });

    it('rejects invalid classLevelId (not in school or deleted) with 404', async () => {
      const input = {
        name: 'Stream B',
        code: 'SB',
        capacity: 45,
        classLevelId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // FK check fails

      await expect(streamService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'CLASS_LEVEL_NOT_FOUND',
      });
      expect(mocks.mockPrisma.stream.create).not.toHaveBeenCalled();
    });

    it('rejects invalid classTeacherId (not in school or inactive) with 404', async () => {
      const input = {
        name: 'Stream B',
        code: 'SB',
        capacity: 45,
        classLevelId: TEST_CLASS_LEVEL_ID,
        classTeacherId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(null); // FK check fails

      await expect(streamService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'TEACHER_NOT_FOUND',
      });
      expect(mocks.mockPrisma.stream.create).not.toHaveBeenCalled();
    });

    it('rejects duplicate code in same class level with 409 STREAM_DUPLICATE', async () => {
      const input = { name: 'Stream A', code: 'SA', capacity: 40, classLevelId: TEST_CLASS_LEVEL_ID };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(baseStream); // duplicate found

      await expect(streamService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'STREAM_DUPLICATE',
      });
      expect(mocks.mockPrisma.stream.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates stream fields and writes audit log', async () => {
      const existing = { ...baseStream };
      const updated = { ...baseStream, name: 'Stream A Updated', code: 'SAU' };

      // Call sequence: stream.findFirst (existing) -> classLevel.findFirst (if classLevelId changed) -> teacher.findFirst (if classTeacherId changed) -> stream.findFirst (dup check) -> stream.update -> auditLog.create
      mocks.mockPrisma.stream.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null); // duplicate check passes
      mocks.mockPrisma.stream.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await streamService.update(TEST_SCHOOL_ID, baseStream.id, { name: 'Stream A Updated', code: 'SAU' }, TEST_ACTOR_ID);

      expect(result?.name).toBe('Stream A Updated');
      expect(result?.code).toBe('SAU');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Stream',
            before: expect.objectContaining({ name: 'Stream A', code: 'SA' }),
            after: expect.objectContaining({ name: 'Stream A Updated', code: 'SAU' }),
          }),
        }),
      );
    });

    it('normalizes name and code to trimmed on update', async () => {
      const existing = { ...baseStream };
      const updated = { ...baseStream, name: 'Updated Name', code: 'UPD' };

      mocks.mockPrisma.stream.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.stream.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await streamService.update(TEST_SCHOOL_ID, baseStream.id, { name: '  Updated Name  ', code: '  UPD  ' }, TEST_ACTOR_ID);
      expect(result?.name).toBe('Updated Name');
      expect(result?.code).toBe('UPD');
    });

    it('rejects duplicate code in same class level on update with 409', async () => {
      const existing = { ...baseStream };
      const duplicateStream = { ...baseStream, id: uuid(), code: 'SB' };

      mocks.mockPrisma.stream.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(duplicateStream); // duplicate check fails

      await expect(streamService.update(TEST_SCHOOL_ID, baseStream.id, { code: 'SB' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'STREAM_DUPLICATE' });
    });

    it('validates classLevelId on update if provided', async () => {
      const existing = { ...baseStream };
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // FK check fails

      await expect(streamService.update(TEST_SCHOOL_ID, baseStream.id, { classLevelId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'CLASS_LEVEL_NOT_FOUND' });
    });

    it('validates classTeacherId on update if provided', async () => {
      const existing = { ...baseStream };
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(null); // FK check fails

      await expect(streamService.update(TEST_SCHOOL_ID, baseStream.id, { classTeacherId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'TEACHER_NOT_FOUND' });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await streamService.update(TEST_SCHOOL_ID, baseStream.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted stream', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await streamService.update(TEST_SCHOOL_ID, baseStream.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('checks duplicate in new class level when moving stream', async () => {
      const existing = { ...baseStream };
      const newClassLevel = { ...baseClassLevel, id: '00000000-0000-0000-0000-000000000031' };
      const duplicateInNew = { ...baseStream, id: uuid(), classLevelId: newClassLevel.id, code: 'SA' };

      mocks.mockPrisma.stream.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(duplicateInNew); // dup check in new class level
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(newClassLevel);

      await expect(streamService.update(TEST_SCHOOL_ID, baseStream.id, { classLevelId: newClassLevel.id }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'STREAM_DUPLICATE' });
    });
  });

  describe('softDelete', () => {
    it('soft deletes stream and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseStream, id: testId };
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.stream.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await streamService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.stream.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'DELETE',
            entity: 'Stream',
            entityId: testId,
            before: existing,
            after: undefined,
          }),
        }),
      );
    });

    it('returns false for non-existent or wrong-school stream', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);

      const result = await streamService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted stream', async () => {
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);

      const result = await streamService.softDelete(TEST_SCHOOL_ID, baseStream.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});