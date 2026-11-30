import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    timetable: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    academicYear: {
      findFirst: vi.fn(),
    },
    term: {
      findFirst: vi.fn(),
    },
    classLevel: {
      findFirst: vi.fn(),
    },
    stream: {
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
import { timetableService } from '../src/modules/timetable/timetable.service.js';
import { AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';
const TEST_ACADEMIC_YEAR_ID = '00000000-0000-0000-0000-000000000010';
const TEST_TERM_ID = '00000000-0000-0000-0000-000000000011';
const TEST_CLASS_LEVEL_ID = '00000000-0000-0000-0000-000000000030';
const TEST_STREAM_ID = '00000000-0000-0000-0000-000000000031';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseAcademicYear = {
  id: TEST_ACADEMIC_YEAR_ID,
  schoolId: TEST_SCHOOL_ID,
  name: '2024-2025',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  isCurrent: true,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

const baseTerm = {
  id: TEST_TERM_ID,
  academicYearId: TEST_ACADEMIC_YEAR_ID,
  name: 'Term 1',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-04-30'),
  isCurrent: true,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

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

const baseStream = {
  id: TEST_STREAM_ID,
  classLevelId: TEST_CLASS_LEVEL_ID,
  name: 'Stream A',
  code: 'SA',
  capacity: 40,
  classTeacherId: null,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

const baseTimetable = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  academicYearId: TEST_ACADEMIC_YEAR_ID,
  termId: TEST_TERM_ID,
  classLevelId: TEST_CLASS_LEVEL_ID,
  streamId: TEST_STREAM_ID,
  name: 'Grade 1 Stream A Timetable',
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('TimetableService', () => {
  describe('findAll', () => {
    it('returns paginated timetables with default filters', async () => {
      const timetables = [
        baseTimetable,
        { ...baseTimetable, id: uuid(), name: 'Grade 2 Timetable', classLevelId: uuid() },
      ];
      mocks.mockPrisma.timetable.findMany.mockResolvedValue(timetables);
      mocks.mockPrisma.timetable.count.mockResolvedValue(2);

      const result = await timetableService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.timetable.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
          skip: 0,
          take: 20,
          orderBy: { createdAt: 'desc' },
        }),
      );
    });

    it('applies academicYearId filter', async () => {
      const timetables = [baseTimetable];
      mocks.mockPrisma.timetable.findMany.mockResolvedValue(timetables);
      mocks.mockPrisma.timetable.count.mockResolvedValue(1);

      await timetableService.findAll(TEST_SCHOOL_ID, { academicYearId: TEST_ACADEMIC_YEAR_ID });

      expect(mocks.mockPrisma.timetable.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            academicYearId: TEST_ACADEMIC_YEAR_ID,
          },
        }),
      );
    });

    it('applies termId filter', async () => {
      const timetables = [baseTimetable];
      mocks.mockPrisma.timetable.findMany.mockResolvedValue(timetables);
      mocks.mockPrisma.timetable.count.mockResolvedValue(1);

      await timetableService.findAll(TEST_SCHOOL_ID, { termId: TEST_TERM_ID });

      expect(mocks.mockPrisma.timetable.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            termId: TEST_TERM_ID,
          },
        }),
      );
    });

    it('applies classLevelId filter', async () => {
      const timetables = [baseTimetable];
      mocks.mockPrisma.timetable.findMany.mockResolvedValue(timetables);
      mocks.mockPrisma.timetable.count.mockResolvedValue(1);

      await timetableService.findAll(TEST_SCHOOL_ID, { classLevelId: TEST_CLASS_LEVEL_ID });

      expect(mocks.mockPrisma.timetable.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            classLevelId: TEST_CLASS_LEVEL_ID,
          },
        }),
      );
    });

    it('applies streamId filter', async () => {
      const timetables = [baseTimetable];
      mocks.mockPrisma.timetable.findMany.mockResolvedValue(timetables);
      mocks.mockPrisma.timetable.count.mockResolvedValue(1);

      await timetableService.findAll(TEST_SCHOOL_ID, { streamId: TEST_STREAM_ID });

      expect(mocks.mockPrisma.timetable.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            streamId: TEST_STREAM_ID,
          },
        }),
      );
    });

    it('applies search filter on name', async () => {
      const timetables = [baseTimetable];
      mocks.mockPrisma.timetable.findMany.mockResolvedValue(timetables);
      mocks.mockPrisma.timetable.count.mockResolvedValue(1);

      await timetableService.findAll(TEST_SCHOOL_ID, { search: 'Grade 1' });

      expect(mocks.mockPrisma.timetable.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            OR: [{ name: { contains: 'Grade 1', mode: 'insensitive' } }],
          },
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns timetable when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);

      const result = await timetableService.findById(TEST_SCHOOL_ID, baseTimetable.id);

      expect(result).toEqual(baseTimetable);
      expect(mocks.mockPrisma.timetable.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseTimetable.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
    });

    it('returns null for non-existent or wrong-school timetable', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null);

      const result = await timetableService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted timetable', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null);

      const result = await timetableService.findById(TEST_SCHOOL_ID, baseTimetable.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a timetable with valid data and writes audit log', async () => {
      const input = {
        name: 'Grade 2 Stream A Timetable',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: TEST_TERM_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        streamId: TEST_STREAM_ID,
      };
      const created = { ...baseTimetable, ...input, id: uuid() };

      // Call sequence: academicYear.findFirst (FK) -> term.findFirst (FK) -> classLevel.findFirst (FK) -> stream.findFirst (FK) -> timetable.findFirst (dup) -> timetable.create -> auditLog.create
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(baseStream);
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.timetable.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.name).toBe('Grade 2 Stream A Timetable');
      expect(result.academicYearId).toBe(TEST_ACADEMIC_YEAR_ID);
      expect(result.termId).toBe(TEST_TERM_ID);
      expect(result.classLevelId).toBe(TEST_CLASS_LEVEL_ID);
      expect(result.streamId).toBe(TEST_STREAM_ID);
      expect(result.schoolId).toBe(TEST_SCHOOL_ID);
      expect(mocks.mockPrisma.academicYear.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_ACADEMIC_YEAR_ID, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.term.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_TERM_ID, academicYearId: TEST_ACADEMIC_YEAR_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.classLevel.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_CLASS_LEVEL_ID, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.stream.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_STREAM_ID, classLevelId: TEST_CLASS_LEVEL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.timetable.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, name: 'Grade 2 Stream A Timetable' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'Timetable',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('normalizes name by trimming whitespace', async () => {
      const input = {
        name: '  Grade 2 Timetable  ',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: TEST_TERM_ID,
      };
      const created = { ...baseTimetable, id: uuid(), name: 'Grade 2 Timetable', classLevelId: null, streamId: null };

      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.timetable.create.mockResolvedValue(created);

      const result = await timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.name).toBe('Grade 2 Timetable');
    });

    it('rejects invalid academicYearId (not in school or deleted) with 404', async () => {
      const input = {
        name: 'Timetable',
        academicYearId: '00000000-0000-0000-0000-000000000099',
        termId: TEST_TERM_ID,
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // FK check fails

      await expect(timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'ACADEMIC_YEAR_NOT_FOUND',
      });
      expect(mocks.mockPrisma.timetable.create).not.toHaveBeenCalled();
    });

    it('rejects termId not belonging to academicYearId with 404', async () => {
      const input = {
        name: 'Timetable',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // term not found in academic year

      await expect(timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR',
      });
      expect(mocks.mockPrisma.timetable.create).not.toHaveBeenCalled();
    });

    it('rejects invalid classLevelId (not in school or deleted) with 404', async () => {
      const input = {
        name: 'Timetable',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: TEST_TERM_ID,
        classLevelId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // FK check fails

      await expect(timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'CLASS_LEVEL_NOT_FOUND',
      });
      expect(mocks.mockPrisma.timetable.create).not.toHaveBeenCalled();
    });

    it('rejects streamId not belonging to classLevelId with 404', async () => {
      const input = {
        name: 'Timetable',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: TEST_TERM_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        streamId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null); // stream not found in class level

      await expect(timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'STREAM_NOT_FOUND_IN_CLASS_LEVEL',
      });
      expect(mocks.mockPrisma.timetable.create).not.toHaveBeenCalled();
    });

    it('rejects duplicate name in same term/academicYear/classLevel/stream with 409 TIMETABLE_DUPLICATE', async () => {
      const input = {
        name: 'Grade 1 Stream A Timetable',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: TEST_TERM_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        streamId: TEST_STREAM_ID,
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(baseStream);
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable); // duplicate found

      await expect(timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'TIMETABLE_DUPLICATE',
      });
      expect(mocks.mockPrisma.timetable.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, name: input.name, deletedAt: null }),
        }),
      );
      expect(mocks.mockPrisma.timetable.create).not.toHaveBeenCalled();
    });

    it('allows unnamed timetables to coexist (no duplicate check when name is absent)', async () => {
      const input = {
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        termId: TEST_TERM_ID,
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.timetable.create.mockResolvedValue({ ...baseTimetable, name: null });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      await timetableService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(mocks.mockPrisma.timetable.findFirst).not.toHaveBeenCalled();
      expect(mocks.mockPrisma.timetable.create).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates timetable fields and writes audit log', async () => {
      const existing = { ...baseTimetable };
      const updated = { ...baseTimetable, name: 'Updated Timetable Name' };

      // Call sequence: timetable.findFirst (existing) -> academicYear/term/classLevel/stream FK checks -> timetable.findFirst (dup) -> timetable.update -> auditLog.create
      mocks.mockPrisma.timetable.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null); // duplicate check passes
      mocks.mockPrisma.timetable.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { name: 'Updated Timetable Name' }, TEST_ACTOR_ID);

      expect(result?.name).toBe('Updated Timetable Name');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Timetable',
            before: expect.objectContaining({ name: 'Grade 1 Stream A Timetable' }),
            after: expect.objectContaining({ name: 'Updated Timetable Name' }),
          }),
        }),
      );
    });

    it('normalizes name to trimmed on update', async () => {
      const existing = { ...baseTimetable };
      const updated = { ...baseTimetable, name: 'Updated Name' };

      mocks.mockPrisma.timetable.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.timetable.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { name: '  Updated Name  ' }, TEST_ACTOR_ID);
      expect(result?.name).toBe('Updated Name');
    });

    it('rejects duplicate name in same scope on update with 409', async () => {
      const existing = { ...baseTimetable };
      const duplicateTimetable = { ...baseTimetable, id: uuid(), name: 'Other Timetable' };

      mocks.mockPrisma.timetable.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(duplicateTimetable); // duplicate check fails

      await expect(timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { name: 'Other Timetable' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'TIMETABLE_DUPLICATE' });
    });

    it('validates academicYearId on update if provided', async () => {
      const existing = { ...baseTimetable };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // FK check fails

      await expect(timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { academicYearId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'ACADEMIC_YEAR_NOT_FOUND' });
    });

    it('validates termId belongs to academicYearId on update', async () => {
      const existing = { ...baseTimetable };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // term not in academic year

      await expect(timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { termId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR' });
    });

    it('validates classLevelId on update if provided', async () => {
      const existing = { ...baseTimetable };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null); // FK check fails

      await expect(timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { classLevelId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'CLASS_LEVEL_NOT_FOUND' });
    });

    it('validates streamId belongs to classLevelId on update', async () => {
      const existing = { ...baseTimetable };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null); // stream not in class level

      await expect(timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { classLevelId: TEST_CLASS_LEVEL_ID, streamId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'STREAM_NOT_FOUND_IN_CLASS_LEVEL' });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted timetable', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('validates the existing term against a newly provided academicYearId', async () => {
      const existing = { ...baseTimetable };
      const newYearId = '00000000-0000-0000-0000-000000000011';
      const newYear = { ...baseAcademicYear, id: newYearId };

      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(newYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // existing term not in new year

      await expect(
        timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { academicYearId: newYearId }, TEST_ACTOR_ID),
      ).rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR' });
      expect(mocks.mockPrisma.term.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: baseTimetable.termId, academicYearId: newYearId }),
        }),
      );
    });

    it('allows a successful academicYearId change when the term belongs to the new year', async () => {
      const existing = { ...baseTimetable };
      const newYearId = '00000000-0000-0000-0000-000000000011';
      const newYear = { ...baseAcademicYear, id: newYearId };
      const updated = { ...baseTimetable, academicYearId: newYearId };

      mocks.mockPrisma.timetable.findFirst
        .mockResolvedValueOnce(existing) // find existing
        .mockResolvedValueOnce(null);     // duplicate check in new scope
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(newYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.timetable.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableService.update(TEST_SCHOOL_ID, baseTimetable.id, { academicYearId: newYearId }, TEST_ACTOR_ID);
      expect(result?.academicYearId).toBe(newYearId);
      expect(mocks.mockPrisma.timetable.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ academicYear: { connect: { id: newYearId } } }),
        }),
      );
    });
  });

  describe('softDelete', () => {
    it('soft deletes timetable and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseTimetable, id: testId };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.timetable.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.timetable.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'DELETE',
            entity: 'Timetable',
            entityId: testId,
            before: existing,
            after: undefined,
          }),
        }),
      );
    });

    it('returns false for non-existent or wrong-school timetable', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null);

      const result = await timetableService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted timetable', async () => {
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null);

      const result = await timetableService.softDelete(TEST_SCHOOL_ID, baseTimetable.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});