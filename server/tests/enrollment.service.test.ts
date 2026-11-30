import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    studentEnrollment: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    student: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    classLevel: {
      findFirst: vi.fn(),
    },
    stream: {
      findFirst: vi.fn(),
    },
    academicYear: {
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
import { enrollmentService } from '../src/modules/students/enrollment.service.js';
import { EnrollmentStatus } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseStudent = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  admissionNumber: 'STU-001',
  firstName: 'John',
  lastName: 'Smith',
  deletedAt: null,
  classLevelId: 'cl-1',
  streamId: 'str-1',
};

const baseClassLevel = { id: 'cl-1', schoolId: TEST_SCHOOL_ID, name: 'Grade 7', code: 'G7' };
const baseStream = { id: 'str-1', classLevelId: 'cl-1', name: 'A', code: 'A' };
const baseAcademicYear = { id: 'ay-1', schoolId: TEST_SCHOOL_ID, name: '2026', isCurrent: true };
const baseTerm = { id: 't-1', academicYearId: 'ay-1', name: 'Term 1', isCurrent: true };

const baseEnrollment = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  studentId: baseStudent.id,
  classLevelId: 'cl-1',
  streamId: 'str-1',
  academicYearId: 'ay-1',
  termId: 't-1',
  status: EnrollmentStatus.ENROLLED,
  enrolledAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('EnrollmentService', () => {
  describe('findAll', () => {
    it('returns paginated enrollments with filters', async () => {
      const enrollments = [baseEnrollment, { ...baseEnrollment, id: uuid(), studentId: uuid() }];
      mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue(enrollments);
      mocks.mockPrisma.studentEnrollment.count.mockResolvedValue(2);

      const result = await enrollmentService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.studentEnrollment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ schoolId: TEST_SCHOOL_ID }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('applies all filters', async () => {
      mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue([]);
      mocks.mockPrisma.studentEnrollment.count.mockResolvedValue(0);

      await enrollmentService.findAll(TEST_SCHOOL_ID, {
        page: 1,
        limit: 10,
        studentId: baseStudent.id,
        classLevelId: 'cl-1',
        streamId: 'str-1',
        academicYearId: 'ay-1',
        termId: 't-1',
        status: EnrollmentStatus.ENROLLED,
      });

      expect(mocks.mockPrisma.studentEnrollment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            schoolId: TEST_SCHOOL_ID,
            studentId: baseStudent.id,
            classLevelId: 'cl-1',
            streamId: 'str-1',
            academicYearId: 'ay-1',
            termId: 't-1',
            status: EnrollmentStatus.ENROLLED,
          }),
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns enrollment with relations when found', async () => {
      const enrollmentWithRelations = {
        ...baseEnrollment,
        student: baseStudent,
        classLevel: baseClassLevel,
        stream: baseStream,
        academicYear: baseAcademicYear,
        term: baseTerm,
      };
      mocks.mockPrisma.studentEnrollment.findFirst.mockResolvedValue(enrollmentWithRelations);

      const result = await enrollmentService.findById(TEST_SCHOOL_ID, baseEnrollment.id);

      expect(result).toEqual(enrollmentWithRelations);
      expect(mocks.mockPrisma.studentEnrollment.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseEnrollment.id, schoolId: TEST_SCHOOL_ID } }),
      );
    });

    it('returns null for non-existent or wrong-school enrollment', async () => {
      mocks.mockPrisma.studentEnrollment.findFirst.mockResolvedValue(null);

      const result = await enrollmentService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    const validInput = {
      studentId: baseStudent.id,
      classLevelId: 'cl-1',
      streamId: 'str-1',
      academicYearId: 'ay-1',
      termId: 't-1',
      status: EnrollmentStatus.ENROLLED,
    };

    it('creates an enrollment with valid data and writes audit log', async () => {
      const created = { ...baseEnrollment, id: uuid() };
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(baseStream);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.studentEnrollment.findUnique.mockResolvedValue(null);
      mocks.mockPrisma.studentEnrollment.create.mockResolvedValue(created);
      mocks.mockPrisma.student.update.mockResolvedValue({});
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await enrollmentService.create(TEST_SCHOOL_ID, validInput, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.studentId).toBe(validInput.studentId);
      expect(result.status).toBe(EnrollmentStatus.ENROLLED);
      expect(mocks.mockPrisma.studentEnrollment.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID }) }),
      );
      expect(mocks.mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: baseStudent.id },
          data: { classLevelId: 'cl-1', streamId: 'str-1' },
        }),
      );
    });

    it('rejects if student not found', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(enrollmentService.create(TEST_SCHOOL_ID, validInput, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404 });
    });

    it('rejects duplicate enrollment for same academic year', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(baseStream);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);
      mocks.mockPrisma.studentEnrollment.findUnique.mockResolvedValue(baseEnrollment);

      await expect(enrollmentService.create(TEST_SCHOOL_ID, validInput, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409 });
    });

    it('rejects if stream not in class level', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(baseClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(null);

      await expect(enrollmentService.create(TEST_SCHOOL_ID, validInput, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('update', () => {
    it('updates enrollment and writes audit log', async () => {
      const existing = { ...baseEnrollment };
      const updated = { ...baseEnrollment, streamId: 'str-2', status: EnrollmentStatus.ENROLLED };
      mocks.mockPrisma.studentEnrollment.findUnique.mockResolvedValue(existing);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue({ id: 'str-2', classLevelId: 'cl-1' });
      mocks.mockPrisma.studentEnrollment.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await enrollmentService.update(TEST_SCHOOL_ID, baseEnrollment.id, { streamId: 'str-2' }, TEST_ACTOR_ID);

      expect(result?.streamId).toBe('str-2');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'StudentEnrollment',
          }),
        }),
      );
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.studentEnrollment.findUnique.mockResolvedValue({ ...baseEnrollment, schoolId: 'other-school' });

      const result = await enrollmentService.update(TEST_SCHOOL_ID, baseEnrollment.id, { streamId: 'str-2' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });
  });

  describe('promoteStudent', () => {
    const promoteInput = {
      studentId: baseStudent.id,
      newClassLevelId: 'cl-2',
      newStreamId: 'str-2',
      newAcademicYearId: 'ay-2',
      newTermId: 't-2',
      status: EnrollmentStatus.PROMOTED,
    };

    it('creates new enrollment, marks old as PROMOTED, updates student class/stream', async () => {
      const currentEnrollment = { ...baseEnrollment, academicYear: { isCurrent: true } };
      const newAcademicYear = { ...baseAcademicYear, id: 'ay-2', isCurrent: true };
      const newClassLevel = { ...baseClassLevel, id: 'cl-2', name: 'Grade 8' };
      const newStream = { ...baseStream, id: 'str-2', classLevelId: 'cl-2' };
      const newTerm = { ...baseTerm, id: 't-2', academicYearId: 'ay-2' };
      const newEnrollment = { 
        ...baseEnrollment, 
        id: uuid(), 
        classLevelId: 'cl-2',
        streamId: 'str-2',
        academicYearId: 'ay-2',
        termId: 't-2',
        status: EnrollmentStatus.PROMOTED,
      };

      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.studentEnrollment.findFirst.mockResolvedValue(currentEnrollment);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(newClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(newStream);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(newAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(newTerm);
      mocks.mockPrisma.studentEnrollment.findUnique.mockResolvedValue(null);
      mocks.mockPrisma.studentEnrollment.create.mockResolvedValue(newEnrollment);
      mocks.mockPrisma.studentEnrollment.update.mockResolvedValue({ ...currentEnrollment, status: EnrollmentStatus.PROMOTED });
      mocks.mockPrisma.student.update.mockResolvedValue({});
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await enrollmentService.promoteStudent(TEST_SCHOOL_ID, promoteInput, TEST_ACTOR_ID);

      expect(result.studentId).toBe(promoteInput.studentId);
      expect(result.classLevelId).toBe('cl-2');
      expect(result.streamId).toBe('str-2');
      expect(result.academicYearId).toBe('ay-2');
      expect(result.status).toBe(EnrollmentStatus.PROMOTED);
      expect(mocks.mockPrisma.studentEnrollment.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: currentEnrollment.id }, data: { status: EnrollmentStatus.PROMOTED } }),
      );
      expect(mocks.mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: baseStudent.id },
          data: { classLevelId: 'cl-2', streamId: 'str-2' },
        }),
      );
    });

    it('rejects if student already enrolled in new academic year', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.studentEnrollment.findFirst.mockResolvedValue({ ...baseEnrollment, academicYear: { isCurrent: true } });
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue({ ...baseClassLevel, id: 'cl-2' });
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ ...baseAcademicYear, id: 'ay-2' });
      mocks.mockPrisma.studentEnrollment.findUnique.mockResolvedValue({ ...baseEnrollment, academicYearId: 'ay-2' });

      await expect(enrollmentService.promoteStudent(TEST_SCHOOL_ID, promoteInput, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('transferStudent', () => {
    const transferInput = {
      studentId: baseStudent.id,
      newClassLevelId: 'cl-2',
      newStreamId: 'str-2',
      newTermId: 't-2',
    };

    it('creates new enrollment with TRANSFERRED status, preserves history', async () => {
      const currentEnrollment = { ...baseEnrollment, term: { isCurrent: true } };
      const newClassLevel = { ...baseClassLevel, id: 'cl-2' };
      const newStream = { ...baseStream, id: 'str-2', classLevelId: 'cl-2' };
      const newTerm = { ...baseTerm, id: 't-2', academicYearId: 'ay-1' };
      const newEnrollment = { 
        ...baseEnrollment, 
        id: uuid(), 
        classLevelId: 'cl-2',
        streamId: 'str-2',
        termId: 't-2',
        status: EnrollmentStatus.TRANSFERRED,
      };

      mocks.mockPrisma.student.findFirst.mockResolvedValue(baseStudent);
      mocks.mockPrisma.studentEnrollment.findFirst.mockResolvedValue(currentEnrollment);
      mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(newClassLevel);
      mocks.mockPrisma.stream.findFirst.mockResolvedValue(newStream);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(newTerm);
      mocks.mockPrisma.studentEnrollment.create.mockResolvedValue(newEnrollment);
      mocks.mockPrisma.student.update.mockResolvedValue({});
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await enrollmentService.transferStudent(TEST_SCHOOL_ID, transferInput, TEST_ACTOR_ID);

      expect(result.studentId).toBe(transferInput.studentId);
      expect(result.classLevelId).toBe('cl-2');
      expect(result.streamId).toBe('str-2');
      expect(result.status).toBe(EnrollmentStatus.TRANSFERRED);
      expect(mocks.mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: baseStudent.id },
          data: { classLevelId: 'cl-2', streamId: 'str-2' },
        }),
      );
    });
  });
});