import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    timetableEntry: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    timetable: {
      findFirst: vi.fn(),
    },
    subject: {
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
import { timetableEntryService } from '../src/modules/timetable/timetable-entry.service.js';
import { AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';
const TEST_TIMETABLE_ID = '00000000-0000-0000-0000-000000000050';
const TEST_TERM_ID = '00000000-0000-0000-0000-000000000060';
const TEST_SUBJECT_ID = '00000000-0000-0000-0000-000000000070';
const TEST_TEACHER_ID = '00000000-0000-0000-0000-000000000080';
const TEST_STREAM_ID = '00000000-0000-0000-0000-000000000090';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseTimetable = {
  id: TEST_TIMETABLE_ID,
  schoolId: TEST_SCHOOL_ID,
  academicYearId: '00000000-0000-0000-0000-000000000010',
  termId: TEST_TERM_ID,
  classLevelId: '00000000-0000-0000-0000-000000000030',
  streamId: TEST_STREAM_ID,
  name: 'Term 1 Timetable',
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
  term: {
    id: TEST_TERM_ID,
    schoolId: TEST_SCHOOL_ID,
    academicYearId: '00000000-0000-0000-0000-000000000010',
    name: 'Term 1',
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-04-30'),
    isCurrent: true,
    createdAt: new Date('2024-01-01T08:00:00.000Z'),
    updatedAt: new Date('2024-01-01T08:00:00.000Z'),
    deletedAt: null,
  },
};

const baseSubject = {
  id: TEST_SUBJECT_ID,
  schoolId: TEST_SCHOOL_ID,
  learningAreaId: '00000000-0000-0000-0000-000000000020',
  name: 'Mathematics',
  code: 'MATH',
  isOptional: false,
  category: 'CORE',
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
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

const baseEntry = {
  id: uuid(),
  timetableId: TEST_TIMETABLE_ID,
  dayOfWeek: 1, // Monday
  period: 1,
  startTime: '08:00',
  endTime: '08:40',
  subjectId: TEST_SUBJECT_ID,
  teacherId: TEST_TEACHER_ID,
  room: 'Room 101',
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
  timetable: baseTimetable,
  subject: baseSubject,
  teacher: baseTeacher,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('TimetableEntryService', () => {
  describe('findAll', () => {
    it('returns paginated entries with default filters', async () => {
      const entries = [
        baseEntry,
        { ...baseEntry, id: uuid(), period: 2, startTime: '08:40', endTime: '09:20' },
      ];
      mocks.mockPrisma.timetableEntry.findMany.mockResolvedValue(entries);
      mocks.mockPrisma.timetableEntry.count.mockResolvedValue(2);

      const result = await timetableEntryService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.timetableEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { timetable: { schoolId: TEST_SCHOOL_ID, deletedAt: null }, deletedAt: null },
          skip: 0,
          take: 20,
          orderBy: [{ dayOfWeek: 'asc' }, { period: 'asc' }],
          include: expect.any(Object),
        }),
      );
    });

    it('applies timetableId filter', async () => {
      const entries = [baseEntry];
      mocks.mockPrisma.timetableEntry.findMany.mockResolvedValue(entries);
      mocks.mockPrisma.timetableEntry.count.mockResolvedValue(1);

      await timetableEntryService.findAll(TEST_SCHOOL_ID, { timetableId: TEST_TIMETABLE_ID });

      expect(mocks.mockPrisma.timetableEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            timetable: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
            deletedAt: null,
            timetableId: TEST_TIMETABLE_ID,
          },
        }),
      );
    });

    it('applies dayOfWeek filter', async () => {
      const entries = [baseEntry];
      mocks.mockPrisma.timetableEntry.findMany.mockResolvedValue(entries);
      mocks.mockPrisma.timetableEntry.count.mockResolvedValue(1);

      await timetableEntryService.findAll(TEST_SCHOOL_ID, { dayOfWeek: 1 });

      expect(mocks.mockPrisma.timetableEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            timetable: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
            deletedAt: null,
            dayOfWeek: 1,
          },
        }),
      );
    });

    it('applies subjectId filter', async () => {
      const entries = [baseEntry];
      mocks.mockPrisma.timetableEntry.findMany.mockResolvedValue(entries);
      mocks.mockPrisma.timetableEntry.count.mockResolvedValue(1);

      await timetableEntryService.findAll(TEST_SCHOOL_ID, { subjectId: TEST_SUBJECT_ID });

      expect(mocks.mockPrisma.timetableEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            timetable: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
            deletedAt: null,
            subjectId: TEST_SUBJECT_ID,
          },
        }),
      );
    });

    it('applies teacherId filter', async () => {
      const entries = [baseEntry];
      mocks.mockPrisma.timetableEntry.findMany.mockResolvedValue(entries);
      mocks.mockPrisma.timetableEntry.count.mockResolvedValue(1);

      await timetableEntryService.findAll(TEST_SCHOOL_ID, { teacherId: TEST_TEACHER_ID });

      expect(mocks.mockPrisma.timetableEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            timetable: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
            deletedAt: null,
            teacherId: TEST_TEACHER_ID,
          },
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns entry when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(baseEntry);

      const result = await timetableEntryService.findById(TEST_SCHOOL_ID, baseEntry.id);

      expect(result).toEqual(baseEntry);
      expect(mocks.mockPrisma.timetableEntry.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: baseEntry.id, timetable: { schoolId: TEST_SCHOOL_ID, deletedAt: null }, deletedAt: null },
          include: expect.any(Object),
        }),
      );
    });

    it('returns null for non-existent or wrong-school entry', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null);

      const result = await timetableEntryService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted entry', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null);

      const result = await timetableEntryService.findById(TEST_SCHOOL_ID, baseEntry.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates an entry with valid data and writes audit log', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 1,
        period: 2,
        startTime: '08:40',
        endTime: '09:20',
        subjectId: TEST_SUBJECT_ID,
        teacherId: TEST_TEACHER_ID,
        room: 'Room 102',
      };
      const created = { ...baseEntry, ...input, id: uuid() };

      // Call sequence: timetable.findFirst -> subject.findFirst -> teacher.findFirst -> conflict check -> create -> auditLog
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(baseTeacher);
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null); // no teacher conflict
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null); // no room conflict
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null); // no stream conflict
      mocks.mockPrisma.timetableEntry.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.timetableId).toBe(TEST_TIMETABLE_ID);
      expect(result.dayOfWeek).toBe(1);
      expect(result.period).toBe(2);
      expect(result.startTime).toBe('08:40');
      expect(result.endTime).toBe('09:20');
      expect(result.subjectId).toBe(TEST_SUBJECT_ID);
      expect(result.teacherId).toBe(TEST_TEACHER_ID);
      expect(result.room).toBe('Room 102');
      expect(mocks.mockPrisma.timetable.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_TIMETABLE_ID, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.subject.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_SUBJECT_ID, schoolId: TEST_SCHOOL_ID } }),
      );
      expect(mocks.mockPrisma.teacher.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_TEACHER_ID, schoolId: TEST_SCHOOL_ID, isActive: true } }),
      );
      expect(mocks.mockPrisma.timetableEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ timetableId: TEST_TIMETABLE_ID, period: 2 }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'TimetableEntry',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('creates entry without teacherId and room', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 2,
        period: 1,
        startTime: '08:00',
        endTime: '08:40',
        subjectId: TEST_SUBJECT_ID,
        teacherId: null,
        room: null,
      };
      const created = { ...baseEntry, ...input, id: uuid(), teacherId: null, room: null };

      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null); // no stream conflict
      mocks.mockPrisma.timetableEntry.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.teacherId).toBeNull();
      expect(result.room).toBeNull();
      expect(mocks.mockPrisma.teacher.findFirst).not.toHaveBeenCalled();
    });

    it('rejects invalid timetableId with 404', async () => {
      const input = {
        timetableId: '00000000-0000-0000-0000-000000000099',
        dayOfWeek: 1,
        period: 1,
        startTime: '08:00',
        endTime: '08:40',
        subjectId: TEST_SUBJECT_ID,
      };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(null);

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'TIMETABLE_NOT_FOUND',
      });
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });

    it('rejects invalid subjectId with 404', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 1,
        period: 1,
        startTime: '08:00',
        endTime: '08:40',
        subjectId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(null);

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'SUBJECT_NOT_FOUND',
      });
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });

    it('rejects invalid teacherId with 404', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 1,
        period: 1,
        startTime: '08:00',
        endTime: '08:40',
        subjectId: TEST_SUBJECT_ID,
        teacherId: '00000000-0000-0000-0000-000000000099',
      };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(null);

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'TEACHER_NOT_FOUND',
      });
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });

    it('rejects invalid time range (startTime >= endTime) with 400', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 1,
        period: 1,
        startTime: '08:40',
        endTime: '08:00',
        subjectId: TEST_SUBJECT_ID,
      };
      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 400,
        code: 'INVALID_TIME_RANGE',
      });
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });

    it('rejects teacher conflict with 409 TEACHER_CONFLICT', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 1, // Same day as baseEntry
        period: 1, // Same period as baseEntry
        startTime: '08:00',
        endTime: '08:40',
        subjectId: TEST_SUBJECT_ID,
        teacherId: TEST_TEACHER_ID, // Same teacher as baseEntry
      };

      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(baseTeacher);
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(baseEntry); // Teacher conflict found

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'TEACHER_CONFLICT',
      });
      expect(mocks.mockPrisma.timetableEntry.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            teacherId: TEST_TEACHER_ID,
            dayOfWeek: 1,
            period: 1,
            timetable: { schoolId: TEST_SCHOOL_ID, termId: TEST_TERM_ID, deletedAt: null },
            deletedAt: null,
          }),
        }),
      );
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });

    it('rejects room conflict with 409 ROOM_CONFLICT', async () => {
      const input = {
        timetableId: TEST_TIMETABLE_ID,
        dayOfWeek: 1,
        period: 1,
        startTime: '08:00',
        endTime: '08:40',
        subjectId: TEST_SUBJECT_ID,
        room: 'Room 101', // Same room as baseEntry
      };

      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(baseTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(baseEntry); // Room conflict found

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'ROOM_CONFLICT',
      });
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });

    it('rejects stream conflict with 409 STREAM_CONFLICT', async () => {
      const input = {
        timetableId: '00000000-0000-0000-0000-000000000051', // Different timetable, same stream
        dayOfWeek: 1,
        period: 1,
        startTime: '08:00',
        endTime: '08:40',
        subjectId: TEST_SUBJECT_ID,
      };
      const otherTimetable = { ...baseTimetable, id: input.timetableId, streamId: TEST_STREAM_ID };

      mocks.mockPrisma.timetable.findFirst.mockResolvedValue(otherTimetable);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(baseSubject);
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(baseEntry); // Stream conflict found

      await expect(timetableEntryService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'STREAM_CONFLICT',
      });
      expect(mocks.mockPrisma.timetableEntry.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates entry fields and writes audit log', async () => {
      const existing = { ...baseEntry };
      const updated = { ...baseEntry, period: 3, startTime: '09:20', endTime: '10:00' };

      mocks.mockPrisma.timetableEntry.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null) // no teacher conflict
        .mockResolvedValueOnce(null); // no room conflict
      mocks.mockPrisma.timetableEntry.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { period: 3, startTime: '09:20', endTime: '10:00' }, TEST_ACTOR_ID);

      expect(result?.period).toBe(3);
      expect(result?.startTime).toBe('09:20');
      expect(result?.endTime).toBe('10:00');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'TimetableEntry',
            before: expect.objectContaining({ period: 1, startTime: '08:00', endTime: '08:40' }),
            after: expect.objectContaining({ period: 3, startTime: '09:20', endTime: '10:00' }),
          }),
        }),
      );
    });

    it('validates subjectId on update', async () => {
      const existing = { ...baseEntry };
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.subject.findFirst.mockResolvedValue(null);

      await expect(timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { subjectId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'SUBJECT_NOT_FOUND' });
    });

    it('validates teacherId on update', async () => {
      const existing = { ...baseEntry };
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(null);

      await expect(timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { teacherId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'TEACHER_NOT_FOUND' });
    });

    it('rejects invalid time range on update', async () => {
      const existing = { ...baseEntry };
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(existing);

      await expect(timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { startTime: '09:00', endTime: '08:00' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 400, code: 'INVALID_TIME_RANGE' });
    });

    it('rejects teacher conflict on update with 409', async () => {
      const existing = { ...baseEntry, id: baseEntry.id, teacherId: TEST_TEACHER_ID };
      const otherTeacher = { ...baseTeacher, id: '00000000-0000-0000-0000-000000000081' };
      const conflictingEntry = { ...baseEntry, id: uuid(), teacherId: otherTeacher.id };

      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.teacher.findFirst.mockResolvedValue(otherTeacher);
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(conflictingEntry);

      await expect(timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { teacherId: otherTeacher.id }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'TEACHER_CONFLICT' });
    });

    it('rejects room conflict on update with 409', async () => {
      const existing = { ...baseEntry };
      const conflictingEntry = { ...baseEntry, id: uuid(), room: 'Room 102' };

      mocks.mockPrisma.timetableEntry.findFirst
        .mockResolvedValueOnce(existing) // find existing
        .mockResolvedValueOnce(null)     // no teacher conflict
        .mockResolvedValueOnce(conflictingEntry); // room conflict

      await expect(timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { room: 'Room 102' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'ROOM_CONFLICT' });
    });

    it('rejects stream conflict on update with 409', async () => {
      const existing = { ...baseEntry };
      const otherTimetable = { ...baseTimetable, id: '00000000-0000-0000-0000-000000000051', streamId: TEST_STREAM_ID };
      const conflictingEntry = { ...baseEntry, id: uuid(), timetable: otherTimetable };

      mocks.mockPrisma.timetableEntry.findFirst
        .mockResolvedValueOnce(existing) // find existing
        .mockResolvedValueOnce(null)     // no teacher conflict
        .mockResolvedValueOnce(null)     // no room conflict
        .mockResolvedValueOnce(conflictingEntry); // stream conflict

      await expect(timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { dayOfWeek: 1, period: 1 }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'STREAM_CONFLICT' });
    });

    it('does not conflict with itself on update (excludes current entry)', async () => {
      const existing = { ...baseEntry };
      const updated = { ...baseEntry, room: 'Room 102' };

      mocks.mockPrisma.timetableEntry.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null) // no teacher conflict
        .mockResolvedValueOnce(null); // no room conflict (self excluded)
      mocks.mockPrisma.timetableEntry.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { room: 'Room 102' }, TEST_ACTOR_ID);
      expect(result?.room).toBe('Room 102');
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null);

      const result = await timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { room: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted entry', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null);

      const result = await timetableEntryService.update(TEST_SCHOOL_ID, baseEntry.id, { room: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('soft deletes entry and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseEntry, id: testId };
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.timetableEntry.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await timetableEntryService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.timetableEntry.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'DELETE',
            entity: 'TimetableEntry',
            entityId: testId,
            before: existing,
            after: undefined,
          }),
        }),
      );
    });

    it('returns false for non-existent or wrong-school entry', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null);

      const result = await timetableEntryService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted entry', async () => {
      mocks.mockPrisma.timetableEntry.findFirst.mockResolvedValue(null);

      const result = await timetableEntryService.softDelete(TEST_SCHOOL_ID, baseEntry.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});