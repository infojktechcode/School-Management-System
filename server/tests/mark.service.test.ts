import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    mark: {
      findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(),
    },
    examination: { findFirst: vi.fn(), updateMany: vi.fn() },
    examinationSubject: { findFirst: vi.fn() },
    student: { findFirst: vi.fn(), findMany: vi.fn() },
    subject: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { markService } from '../src/modules/examination/mark.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const EXAM = '00000000-0000-0000-0000-000000000010';
const STUDENT = '00000000-0000-0000-0000-000000000020';
const SUBJECT = '00000000-0000-0000-0000-000000000030';

const baseExam = { id: EXAM, schoolId: SCHOOL, isPublished: false };
const baseMark = {
  id: '00000000-0000-0000-0000-000000000040',
  examinationId: EXAM,
  studentId: STUDENT,
  subjectId: SUBJECT,
  marksObtained: 82,
  maxMarks: 100,
  grade: 'A',
  points: 12,
  remarks: null,
  deletedAt: null,
  examination: baseExam,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
  mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue({ examinationId: EXAM, subjectId: SUBJECT, maxMarks: 100 });
  mocks.mockPrisma.examination.updateMany.mockResolvedValue({ count: 1 });
  mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT, schoolId: SCHOOL, deletedAt: null });
  mocks.mockPrisma.student.findMany.mockResolvedValue([{ id: STUDENT }, { id: '00000000-0000-0000-0000-000000000021' }]);
  mocks.mockPrisma.mark.findMany.mockResolvedValue([]);
});

function mockValidFks() {
  mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
  mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT, schoolId: SCHOOL });
  mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT, schoolId: SCHOOL });
  mocks.mockPrisma.mark.findFirst.mockResolvedValue(null);
}

describe('MarkService', () => {
  it('lists scoped through examination school', async () => {
    mocks.mockPrisma.mark.findMany.mockResolvedValue([baseMark]);
    mocks.mockPrisma.mark.count.mockResolvedValue(1);
    const result = await markService.findAll(SCHOOL, { page: 1, limit: 20, examinationId: EXAM });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.mark.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null, examination: { schoolId: SCHOOL, deletedAt: null }, examinationId: EXAM } }),
    );
  });

  it('creates a mark with computed A grade at 82%', async () => {
    mockValidFks();
    mocks.mockPrisma.mark.create.mockResolvedValue(baseMark);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 82, maxMarks: 100,
    }, ACTOR);
    expect(result.grade).toBe('A');
    expect(result.points).toBe(12);
    expect(mocks.mockPrisma.mark.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ grade: 'A', points: 12, recordedBy: ACTOR }) }),
    );
  });

  it('computes E grade for 29%', async () => {
    mockValidFks();
    const lowMark = { ...baseMark, marksObtained: 29, grade: 'E', points: 1 };
    mocks.mockPrisma.mark.create.mockResolvedValue(lowMark);
    await markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 29, maxMarks: 100,
    }, ACTOR);
    expect(mocks.mockPrisma.mark.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ grade: 'E', points: 1 }) }),
    );
  });

  it('rejects marks above maximum with 400', async () => {
    mockValidFks();
    await expect(markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 101, maxMarks: 100,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_MARKS' });
  });

  it('rejects duplicate mark with 409 MARK_DUPLICATE', async () => {
    mockValidFks();
    mocks.mockPrisma.mark.findFirst.mockResolvedValue(baseMark);
    await expect(markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 82, maxMarks: 100,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 409, code: 'MARK_DUPLICATE' });
  });

  it('rejects writes to a published examination', async () => {
    mockValidFks();
    mocks.mockPrisma.examination.updateMany.mockResolvedValue({ count: 0 });
    await expect(markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 82, maxMarks: 100,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 409, code: 'EXAM_PUBLISHED' });
    expect(mocks.mockPrisma.mark.create).not.toHaveBeenCalled();
  });

  it('rejects cross-school student', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.student.findFirst.mockResolvedValue(null);
    await expect(markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 82, maxMarks: 100,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'STUDENT_NOT_FOUND' });
  });

  const bulk = {
    examinationId: EXAM,
    subjectId: SUBJECT,
    maxMarks: 100,
    entries: [
      { studentId: STUDENT, marksObtained: 82 },
      { studentId: '00000000-0000-0000-0000-000000000021', marksObtained: 45 },
    ],
  };

  it('creates bulk marks with one audit log per row', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT });
    mocks.mockPrisma.student.findMany.mockResolvedValue([
      { id: STUDENT }, { id: bulk.entries[1].studentId },
    ]);
    mocks.mockPrisma.mark.findMany.mockResolvedValue([]);
    mocks.mockPrisma.mark.create.mockResolvedValue(baseMark);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await markService.createBulk(SCHOOL, bulk, ACTOR);
    expect(result).toHaveLength(2);
    expect(mocks.mockPrisma.mark.create).toHaveBeenCalledTimes(2);
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledTimes(2);
  });

  it('rejects repeated student in batch with 409 + details', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT });
    const dupBulk = { ...bulk, entries: [bulk.entries[0], bulk.entries[0]] };
    await expect(markService.createBulk(SCHOOL, dupBulk, ACTOR)).rejects.toMatchObject({
      statusCode: 409, code: 'MARK_DUPLICATE', details: { entries: ['1'] },
    });
    expect(mocks.mockPrisma.mark.create).not.toHaveBeenCalled();
  });

  it('rejects whole bulk batch when a mark exceeds maximum', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    const badBulk = { ...bulk, entries: [{ studentId: STUDENT, marksObtained: 120 }] };
    await expect(markService.createBulk(SCHOOL, badBulk, ACTOR)).rejects.toMatchObject({
      statusCode: 400, code: 'INVALID_MARKS',
    });
  });

  it('rejects bulk writes to a published examination', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.examination.updateMany.mockResolvedValue({ count: 0 });
    await expect(markService.createBulk(SCHOOL, bulk, ACTOR)).rejects.toMatchObject({
      statusCode: 409, code: 'EXAM_PUBLISHED',
    });
    expect(mocks.mockPrisma.mark.create).not.toHaveBeenCalled();
  });

  it('rejects marks for a subject not configured in the examination', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue(null);
    await expect(markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 82, maxMarks: 100,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'EXAMINATION_SUBJECT_NOT_FOUND' });
  });

  it('computes grade from configured maxMarks rather than client payload', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue({ examinationId: EXAM, subjectId: SUBJECT, maxMarks: 50 });
    mocks.mockPrisma.mark.create.mockResolvedValue({ ...baseMark, maxMarks: 50, marksObtained: 40, grade: 'A', points: 12 });
    await markService.create(SCHOOL, {
      examinationId: EXAM, studentId: STUDENT, subjectId: SUBJECT,
      marksObtained: 40, maxMarks: 100, // client tries to inflate by declaring maxMarks 100
    }, ACTOR);
    expect(mocks.mockPrisma.mark.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ maxMarks: 50, grade: 'A', points: 12 }) }),
    );
  });

  it('recomputes grade on update', async () => {
    const updated = { ...baseMark, marksObtained: 78, grade: 'A-', points: 11 };
    mocks.mockPrisma.mark.findFirst.mockResolvedValue(baseMark);
    mocks.mockPrisma.mark.update.mockResolvedValue(updated);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await markService.update(SCHOOL, baseMark.id, { marksObtained: 78 }, ACTOR);
    expect(result?.grade).toBe('A-');
    expect(result?.points).toBe(11);
  });

  it('rejects updates on published exams', async () => {
    mocks.mockPrisma.mark.findFirst.mockResolvedValue(baseMark);
    mocks.mockPrisma.examination.updateMany.mockResolvedValue({ count: 0 });
    await expect(markService.update(SCHOOL, baseMark.id, { marksObtained: 78 }, ACTOR))
      .rejects.toMatchObject({ statusCode: 409, code: 'EXAM_PUBLISHED' });
  });

  it('soft deletes with audit log', async () => {
    mocks.mockPrisma.mark.findFirst.mockResolvedValue(baseMark);
    mocks.mockPrisma.mark.update.mockResolvedValue({ ...baseMark, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await markService.softDelete(SCHOOL, baseMark.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'DELETE', entity: 'Mark' }) }),
    );
  });
});