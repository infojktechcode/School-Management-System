import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    student: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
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
import { studentService } from '../src/modules/students/student.service.js';
import { StudentStatus, Gender, AuditAction } from '@prisma/client';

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
  campusId: null,
  userId: null,
  admissionNumber: 'TEST-001',
  firstName: 'John',
  middleName: 'Doe',
  lastName: 'Smith',
  dateOfBirth: new Date('2010-05-15'),
  gender: Gender.MALE,
  admissionDate: new Date('2024-01-15'),
  status: StudentStatus.ACTIVE,
  photoUrl: null,
  medicalNotes: 'Allergy to peanuts',
  classLevelId: null,
  streamId: null,
  createdAt: new Date('2024-01-15T08:00:00.000Z'),
  updatedAt: new Date('2024-01-15T08:00:00.000Z'),
  deletedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('StudentService', () => {
  describe('findAll', () => {
    it('returns paginated students with filters', async () => {
      const students = [baseStudent, { ...baseStudent, id: uuid(), admissionNumber: 'TEST-002' }];
      mocks.mockPrisma.student.findMany.mockResolvedValue(students);
      mocks.mockPrisma.student.count.mockResolvedValue(2);

      const result = await studentService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, deletedAt: null }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('applies status, classLevel, gender, and search filters', async () => {
      mocks.mockPrisma.student.findMany.mockResolvedValue([]);
      mocks.mockPrisma.student.count.mockResolvedValue(0);

      await studentService.findAll(TEST_SCHOOL_ID, {
        page: 1,
        limit: 10,
        status: StudentStatus.ACTIVE,
        classLevelId: 'cl-1',
        gender: Gender.MALE,
        search: 'John',
      });

      expect(mocks.mockPrisma.student.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            status: StudentStatus.ACTIVE,
            classLevelId: 'cl-1',
            gender: Gender.MALE,
            OR: expect.any(Array),
          }),
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns student with relations when found', async () => {
      const studentWithRelations = {
        ...baseStudent,
        classLevel: { id: 'cl-1', name: 'Grade 7', code: 'G7' },
        stream: { id: 'str-1', name: 'A', code: 'A' },
        campus: null,
        guardians: [{ isPrimary: true, guardian: { id: 'g-1', firstName: 'Jane', lastName: 'Doe' } }],
        enrollments: [],
      };
      mocks.mockPrisma.student.findFirst.mockResolvedValue(studentWithRelations);

      const result = await studentService.findById(TEST_SCHOOL_ID, baseStudent.id);

      expect(result).toEqual(studentWithRelations);
      expect(mocks.mockPrisma.student.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseStudent.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
    });

    it('returns null for non-existent or wrong-school student', async () => {
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null);

      const result = await studentService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a student with valid data and writes audit log', async () => {
      const input = {
        admissionNumber: 'NEW-001',
        firstName: 'Alice',
        middleName: 'Ann',
        lastName: 'Brown',
        dateOfBirth: '2011-03-10',
        gender: Gender.FEMALE,
        photoUrl: null,
        medicalNotes: null,
        campusId: null,
      };
      const created = { ...baseStudent, ...input, id: uuid(), schoolId: TEST_SCHOOL_ID, dateOfBirth: new Date(input.dateOfBirth) };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(null);
      mocks.mockPrisma.student.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await studentService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.admissionNumber).toBe(input.admissionNumber);
      expect(result.status).toBe(StudentStatus.ACTIVE);
      expect(mocks.mockPrisma.student.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, admissionNumber: 'NEW-001' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'Student',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('rejects duplicate admission number with 409', async () => {
      const input = { admissionNumber: 'DUP-001', firstName: 'A', lastName: 'B', dateOfBirth: '2010-01-01', gender: Gender.MALE };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(baseStudent);

      await expect(studentService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'ADMISSION_NUMBER_DUPLICATE',
      });
      expect(mocks.mockPrisma.student.create).not.toHaveBeenCalled();
    });

    it('normalizes admission number to uppercase', async () => {
      const input = { admissionNumber: '  lower-case-001  ', firstName: 'A', lastName: 'B', dateOfBirth: '2010-01-01', gender: Gender.MALE };
      const created = { ...baseStudent, id: uuid(), admissionNumber: 'LOWER-CASE-001' };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(null);
      mocks.mockPrisma.student.create.mockResolvedValue(created);

      const result = await studentService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.admissionNumber).toBe('LOWER-CASE-001');
    });
  });

  describe('update', () => {
    it('updates student fields and writes audit log', async () => {
      const existing = { ...baseStudent };
      const updated = { ...baseStudent, firstName: 'Updated', photoUrl: 'https://example.com/photo.jpg' };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(existing);
      mocks.mockPrisma.student.findFirst.mockResolvedValue(null); // duplicate check
      mocks.mockPrisma.student.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await studentService.update(TEST_SCHOOL_ID, baseStudent.id, { firstName: 'Updated', photoUrl: 'https://example.com/photo.jpg' }, TEST_ACTOR_ID);

      expect(result?.firstName).toBe('Updated');
      expect(result?.photoUrl).toBe('https://example.com/photo.jpg');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Student',
            before: expect.objectContaining({ firstName: 'John' }),
            after: expect.objectContaining({ firstName: 'Updated' }),
          }),
        }),
      );
    });

    it('rejects duplicate admission number on update', async () => {
      const existing = { ...baseStudent };
      const duplicateStudent = { ...baseStudent, id: uuid(), admissionNumber: 'DUP-001' };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(existing);
      mocks.mockPrisma.student.findFirst.mockResolvedValue(duplicateStudent);

      await expect(studentService.update(TEST_SCHOOL_ID, baseStudent.id, { admissionNumber: 'DUP-001' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409 });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.student.findUnique.mockResolvedValue({ ...baseStudent, schoolId: 'other-school' });

      const result = await studentService.update(TEST_SCHOOL_ID, baseStudent.id, { firstName: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });
  });

  describe('updateStatus', () => {
    it('allows valid ACTIVE -> SUSPENDED transition', async () => {
      const existing = { ...baseStudent };
      const updated = { ...baseStudent, status: StudentStatus.SUSPENDED };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(existing);
      mocks.mockPrisma.student.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await studentService.updateStatus(TEST_SCHOOL_ID, baseStudent.id, StudentStatus.SUSPENDED, TEST_ACTOR_ID);

      expect(result?.status).toBe(StudentStatus.SUSPENDED);
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            before: { status: StudentStatus.ACTIVE },
            after: { status: StudentStatus.SUSPENDED },
          }),
        }),
      );
    });

    it('allows valid SUSPENDED -> ACTIVE transition', async () => {
      const suspended = { ...baseStudent, status: StudentStatus.SUSPENDED };
      const active = { ...baseStudent, status: StudentStatus.ACTIVE };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(suspended);
      mocks.mockPrisma.student.update.mockResolvedValue(active);

      const result = await studentService.updateStatus(TEST_SCHOOL_ID, baseStudent.id, StudentStatus.ACTIVE, TEST_ACTOR_ID);
      expect(result?.status).toBe(StudentStatus.ACTIVE);
    });

    it('rejects invalid GRADUATED -> ACTIVE transition', async () => {
      const graduated = { ...baseStudent, status: StudentStatus.GRADUATED };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(graduated);

      await expect(studentService.updateStatus(TEST_SCHOOL_ID, baseStudent.id, StudentStatus.ACTIVE, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 400 });
      expect(mocks.mockPrisma.student.update).not.toHaveBeenCalled();
    });

    it('rejects invalid WITHDRAWN -> GRADUATED transition', async () => {
      const active = { ...baseStudent };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(active);
      mocks.mockPrisma.student.update.mockResolvedValue({ ...active, status: StudentStatus.WITHDRAWN });

      await studentService.updateStatus(TEST_SCHOOL_ID, baseStudent.id, StudentStatus.WITHDRAWN, TEST_ACTOR_ID);

      const withdrawn = { ...baseStudent, status: StudentStatus.WITHDRAWN };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(withdrawn);

      await expect(studentService.updateStatus(TEST_SCHOOL_ID, baseStudent.id, StudentStatus.GRADUATED, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('softDelete', () => {
    it('soft deletes student and writes audit log', async () => {
      const existing = { ...baseStudent };
      mocks.mockPrisma.student.findUnique.mockResolvedValue(existing);
      mocks.mockPrisma.student.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await studentService.softDelete(TEST_SCHOOL_ID, baseStudent.id, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseStudent.id }, data: { deletedAt: expect.any(Date) } }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'DELETE', entity: 'Student', entityId: baseStudent.id }),
        }),
      );
    });

    it('returns false for wrong school', async () => {
      mocks.mockPrisma.student.findUnique.mockResolvedValue({ ...baseStudent, schoolId: 'other-school' });

      const result = await studentService.softDelete(TEST_SCHOOL_ID, baseStudent.id, TEST_ACTOR_ID);
      expect(result).toBeFalsy();
    });
  });
});