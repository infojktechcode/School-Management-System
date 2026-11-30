import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    attendance: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      createMany: vi.fn(),
      update: vi.fn(),
    },
    student: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    classLevel: {
      findFirst: vi.fn(),
    },
    term: {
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
import { attendanceService } from '../src/modules/attendance/attendance.service.js';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';
const TEST_STUDENT_ID = '00000000-0000-0000-0000-000000000010';
const TEST_CLASS_LEVEL_ID = '00000000-0000-0000-0000-000000000020';
const TEST_TERM_ID = '00000000-0000-0000-0000-000000000030';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseStudent = {
  id: TEST_STUDENT_ID,
  schoolId: TEST_SCHOOL_ID,
  studentNumber: 'STU-001',
  firstName: 'Jane',
  lastName: 'Doe',
  classLevelId: TEST_CLASS_LEVEL_ID,
  isActive: true,
  deletedAt: null,
};

const baseClassLevel = {
  id: TEST_CLASS_LEVEL_ID,
  schoolId: TEST_SCHOOL_ID,
  name: 'Grade 1',
  code: 'G1',
  levelOrder: 1,
  section: 'Primary',
  deletedAt: null,
};

const baseTerm = {
  id: TEST_TERM_ID,
  name: 'Term 1',
  academicYearId: '00000000-0000-0000-0000-000000000005',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-04-30'),
  isCurrent: true,
  deletedAt: null,
};

const baseAttendance = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  studentId: TEST_STUDENT_ID,
  classLevelId: TEST_CLASS_LEVEL_ID,
  termId: TEST_TERM_ID,
  date: new Date('2024-01-15'),
  status: 'PRESENT',
  remarks: null,
  recordedBy: null,
  deletedAt: null,
  createdAt: new Date('2024-01-15T08:00:00.000Z'),
  updatedAt: new Date('2024-01-15T08:00:00.000Z'),
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('AttendanceService', () => {
  describe('findAll', () => {
    it('scopes to school and excludes soft-deleted rows', async () => {
      mocks.mockPrisma.attendance.findMany.mockResolvedValue([baseAttendance]);
      mocks.mockPrisma.attendance.count.mockResolvedValue(1);

      const result = await attendanceService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
      expect(mocks.mockPrisma.attendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, deletedAt: null },
          skip: 0,
          take: 20,
          orderBy: { date: 'desc' },
        }),
      );
    });

    it('applies student/class/term/status and date range filters', async () => {
      mocks.mockPrisma.attendance.findMany.mockResolvedValue([]);
      mocks.mockPrisma.attendance.count.mockResolvedValue(0);

      await attendanceService.findAll(TEST_SCHOOL_ID, {
        studentId: TEST_STUDENT_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        termId: TEST_TERM_ID,
        status: 'ABSENT',
        from: '2024-01-01',
        to: '2024-01-31',
      });

      expect(mocks.mockPrisma.attendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            studentId: TEST_STUDENT_ID,
            classLevelId: TEST_CLASS_LEVEL_ID,
            termId: TEST_TERM_ID,
            status: 'ABSENT',
            date: { gte: new Date('2024-01-01'), lte: new Date('2024-01-31') },
          },
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns record when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(baseAttendance);
      const result = await attendanceService.findById(TEST_SCHOOL_ID, baseAttendance.id);
      expect(result).toEqual(baseAttendance);
      expect(mocks.mockPrisma.attendance.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseAttendance.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
    });

    it('returns null for wrong school or soft-deleted', async () => {
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(null);
      expect(await attendanceService.findById(TEST_SCHOOL_ID, uuid())).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a record with FK validation and audit log', async () => {
      const input = {
        studentId: TEST_STUDENT_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        termId: TEST_TERM_ID,
        date: '2024-01-16',
        status: 'LATE' as const,
        remarks: 'Arrived late',
      };
      const created = { ...baseAttendance, ...input, id: uuid(), date: new Date('2024-01-16') };

      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.attendance.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await attendanceService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.status).toBe('LATE');
      expect(mocks.mockPrisma.student.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_STUDENT_ID, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.attendance.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, studentId: TEST_STUDENT_ID, date: new Date('2024-01-16'), deletedAt: null },
        }),
      );
      expect(mocks.mockPrisma.attendance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, studentId: TEST_STUDENT_ID, status: 'LATE', recordedBy: TEST_ACTOR_ID }),
        }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'CREATE', entity: 'Attendance', schoolId: TEST_SCHOOL_ID }),
        }),
      );
    });

    it('rejects student from another school with 404 STUDENT_NOT_FOUND', async () => {
      const input = {
        studentId: uuid(),
        classLevelId: TEST_CLASS_LEVEL_ID,
        termId: TEST_TERM_ID,
        date: '2024-01-16',
        status: 'PRESENT' as const,
      };
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(attendanceService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'STUDENT_NOT_FOUND',
      });
      expect(mocks.mockPrisma.attendance.create).not.toHaveBeenCalled();
    });

    it('rejects class level from another school with 404 CLASS_LEVEL_NOT_FOUND', async () => {
      const input = {
        studentId: TEST_STUDENT_ID,
        classLevelId: uuid(),
        termId: TEST_TERM_ID,
        date: '2024-01-16',
        status: 'PRESENT' as const,
      };
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);

      await expect(attendanceService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'CLASS_LEVEL_NOT_FOUND',
      });
    });

    it('rejects term from another school with 404 TERM_NOT_FOUND', async () => {
      const input = {
        studentId: TEST_STUDENT_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        termId: uuid(),
        date: '2024-01-16',
        status: 'PRESENT' as const,
      };
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      await expect(attendanceService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'TERM_NOT_FOUND',
      });
    });

    it('rejects duplicate student/date with 409 ATTENDANCE_DUPLICATE', async () => {
      const input = {
        studentId: TEST_STUDENT_ID,
        classLevelId: TEST_CLASS_LEVEL_ID,
        termId: TEST_TERM_ID,
        date: '2024-01-15',
        status: 'PRESENT' as const,
      };
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(baseAttendance);

      await expect(attendanceService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'ATTENDANCE_DUPLICATE',
      });
      expect(mocks.mockPrisma.attendance.create).not.toHaveBeenCalled();
    });
  });

  describe('createBulk', () => {
    const bulkInput = {
      classLevelId: TEST_CLASS_LEVEL_ID,
      termId: TEST_TERM_ID,
      date: '2024-01-17',
      entries: [
        { studentId: TEST_STUDENT_ID, status: 'PRESENT' as const },
        { studentId: '00000000-0000-0000-0000-000000000011', status: 'ABSENT' as const },
      ],
    };

    it('creates all entries atomically with one audit log per row', async () => {
      const student2 = { ...baseStudent, id: bulkInput.entries[1].studentId, studentNumber: 'STU-002' };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.student.findMany.mockResolvedValue([baseStudent, student2]);
      mocks.mockPrisma.attendance.findMany.mockResolvedValue([]);
      mocks.mockPrisma.attendance.create.mockResolvedValue(baseAttendance);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await attendanceService.createBulk(TEST_SCHOOL_ID, bulkInput, TEST_ACTOR_ID);

      expect(result).toHaveLength(2);
      expect(mocks.mockPrisma.attendance.create).toHaveBeenCalledTimes(2);
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledTimes(2);
      expect(mocks.mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: TEST_SCHOOL_ID, deletedAt: null, id: { in: [TEST_STUDENT_ID, student2.id] } },
        }),
      );
    });

    it('rejects whole batch when one student is not in school', async () => {
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.student.findMany.mockResolvedValue([baseStudent]); // second student missing

      await expect(attendanceService.createBulk(TEST_SCHOOL_ID, bulkInput, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'STUDENT_NOT_FOUND',
      });
      expect(mocks.mockPrisma.attendance.create).not.toHaveBeenCalled();
    });

    it('rejects a batch containing the same student twice with 409 + details', async () => {
      const duplicateBulk = {
        ...bulkInput,
        entries: [
          { studentId: TEST_STUDENT_ID, status: 'PRESENT' as const },
          { studentId: TEST_STUDENT_ID, status: 'ABSENT' as const },
        ],
      };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);

      await expect(attendanceService.createBulk(TEST_SCHOOL_ID, duplicateBulk, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'ATTENDANCE_DUPLICATE',
        details: { entries: ['1'] },
      });
      expect(mocks.mockPrisma.attendance.create).not.toHaveBeenCalled();
    });

    it('rejects whole batch when one student already has attendance for the date', async () => {
      const student2 = { ...baseStudent, id: bulkInput.entries[1].studentId };
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.student.findMany.mockResolvedValue([baseStudent, student2]);
      mocks.mockPrisma.attendance.findMany.mockResolvedValue([baseAttendance]); // first student duplicates

      await expect(attendanceService.createBulk(TEST_SCHOOL_ID, bulkInput, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'ATTENDANCE_DUPLICATE',
      });
      expect(mocks.mockPrisma.attendance.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates status/remarks with audit log', async () => {
      const existing = { ...baseAttendance };
      const updated = { ...baseAttendance, status: 'ABSENT', remarks: 'Sick' };

      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.attendance.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await attendanceService.update(TEST_SCHOOL_ID, baseAttendance.id, { status: 'ABSENT', remarks: 'Sick' }, TEST_ACTOR_ID);

      expect(result?.status).toBe('ABSENT');
      expect(result?.remarks).toBe('Sick');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Attendance',
            before: expect.objectContaining({ status: 'PRESENT' }),
            after: expect.objectContaining({ status: 'ABSENT' }),
          }),
        }),
      );
    });

    it('revalidates changed classLevelId', async () => {
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(baseAttendance);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);
      await expect(
        attendanceService.update(TEST_SCHOOL_ID, baseAttendance.id, { classLevelId: uuid() }, TEST_ACTOR_ID),
      ).rejects.toMatchObject({ statusCode: 404, code: 'CLASS_LEVEL_NOT_FOUND' });
    });

    it('returns null for wrong school or soft-deleted', async () => {
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(null);
      expect(await attendanceService.update(TEST_SCHOOL_ID, baseAttendance.id, { status: 'ABSENT' }, TEST_ACTOR_ID)).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('sets deletedAt and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseAttendance, id: testId };
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.attendance.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await attendanceService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'DELETE', entity: 'Attendance', entityId: testId }),
        }),
      );
    });

    it('returns false for missing record', async () => {
      mocks.mockPrisma.attendance.findFirst.mockResolvedValue(null);
      expect(await attendanceService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID)).toBe(false);
    });
  });
});