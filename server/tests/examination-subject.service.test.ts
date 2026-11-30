import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    examinationSubject: {
      findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(),
    },
    examination: { findFirst: vi.fn() },
    subject: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { examinationSubjectService } from '../src/modules/examination/examination-subject.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const EXAM = '00000000-0000-0000-0000-000000000010';
const SUBJECT = '00000000-0000-0000-0000-000000000020';

const base = {
  id: '00000000-0000-0000-0000-000000000030',
  examinationId: EXAM,
  subjectId: SUBJECT,
  maxMarks: 100,
  passMarks: 40,
  examDate: null,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
});

describe('ExaminationSubjectService', () => {
  it('lists scoped through examination school', async () => {
    mocks.mockPrisma.examinationSubject.findMany.mockResolvedValue([base]);
    mocks.mockPrisma.examinationSubject.count.mockResolvedValue(1);
    const result = await examinationSubjectService.findAll(SCHOOL, { page: 1, limit: 20, examinationId: EXAM });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.examinationSubject.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null, examinationId: EXAM, examination: { schoolId: SCHOOL, deletedAt: null } } }),
    );
  });

  it('creates with FK checks and audit log', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: EXAM });
    mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT });
    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.examinationSubject.create.mockResolvedValue(base);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await examinationSubjectService.create(SCHOOL, {
      examinationId: EXAM, subjectId: SUBJECT, maxMarks: 100, passMarks: 40,
    }, ACTOR);
    expect(result.id).toBe(base.id);
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'CREATE', entity: 'ExaminationSubject' }) }),
    );
  });

  it('rejects examination from another school', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(null);
    await expect(examinationSubjectService.create(SCHOOL, {
      examinationId: EXAM, subjectId: SUBJECT, maxMarks: 100, passMarks: 40,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'EXAMINATION_NOT_FOUND' });
  });

  it('rejects subject from another school', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: EXAM });
    mocks.mockPrisma.subject.findFirst.mockResolvedValue(null);
    await expect(examinationSubjectService.create(SCHOOL, {
      examinationId: EXAM, subjectId: SUBJECT, maxMarks: 100, passMarks: 40,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'SUBJECT_NOT_FOUND' });
  });

  it('rejects duplicate subject in exam with 409', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: EXAM });
    mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT });
    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue(base);
    await expect(examinationSubjectService.create(SCHOOL, {
      examinationId: EXAM, subjectId: SUBJECT, maxMarks: 100, passMarks: 40,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 409, code: 'EXAMINATION_SUBJECT_DUPLICATE' });
  });

  it('rejects passMarks above maxMarks', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: EXAM });
    mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT });
    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue(null);
    await expect(examinationSubjectService.create(SCHOOL, {
      examinationId: EXAM, subjectId: SUBJECT, maxMarks: 100, passMarks: 101,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_PASS_MARKS' });
  });

  it('updates and soft deletes', async () => {
    const updated = { ...base, maxMarks: 120 };
    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue(base);
    mocks.mockPrisma.examinationSubject.update.mockResolvedValue(updated);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect((await examinationSubjectService.update(SCHOOL, base.id, { maxMarks: 120 }, ACTOR))?.maxMarks).toBe(120);

    mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue(base);
    expect(await examinationSubjectService.softDelete(SCHOOL, base.id, ACTOR)).toBe(true);
  });
});