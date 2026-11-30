import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    reportCard: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    student: { findFirst: vi.fn(), findMany: vi.fn() },
    classLevel: { findFirst: vi.fn() },
    term: { findFirst: vi.fn() },
    mark: { findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { reportCardService } from '../src/modules/grading/report-card.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const STUDENT = '00000000-0000-0000-0000-000000000010';
const TERM = '00000000-0000-0000-0000-000000000020';

const base = {
  id: '00000000-0000-0000-0000-000000000030',
  schoolId: SCHOOL,
  studentId: STUDENT,
  termId: TERM,
  classLevelId: null,
  totalMarks: 180,
  average: 90,
  position: 1,
  teacherRemarks: null,
  principalRemarks: null,
  publishedAt: null,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
  mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT, schoolId: SCHOOL, deletedAt: null });
  mocks.mockPrisma.student.findMany.mockResolvedValue([
    { id: STUDENT, classLevelId: '00000000-0000-0000-0000-000000000099' },
    { id: '00000000-0000-0000-0000-000000000011', classLevelId: '00000000-0000-0000-0000-000000000099' },
    { id: '00000000-0000-0000-0000-000000000012', classLevelId: '00000000-0000-0000-0000-000000000099' },
  ]);
  mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: TERM });
});

describe('ReportCardService', () => {
  it('lists scoped to school', async () => {
    mocks.mockPrisma.reportCard.findMany.mockResolvedValue([base]);
    mocks.mockPrisma.reportCard.count.mockResolvedValue(1);
    const result = await reportCardService.findAll(SCHOOL, { page: 1, limit: 20 });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.reportCard.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { schoolId: SCHOOL, deletedAt: null } }),
    );
  });

  it('creates with duplicate guard and audit log', async () => {
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.reportCard.create.mockResolvedValue(base);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await reportCardService.create(SCHOOL, { studentId: STUDENT, termId: TERM }, ACTOR);
    expect(result.id).toBe(base.id);
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'CREATE', entity: 'ReportCard' }) }),
    );
  });

  it('rejects duplicate student/term with 409', async () => {
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(base);
    await expect(reportCardService.create(SCHOOL, { studentId: STUDENT, termId: TERM }, ACTOR))
      .rejects.toMatchObject({ statusCode: 409, code: 'REPORT_CARD_DUPLICATE' });
  });

  it('generates totals, averages and dense-ranked positions', async () => {
    const s2 = '00000000-0000-0000-0000-000000000011';
    const s3 = '00000000-0000-0000-0000-000000000012';
    mocks.mockPrisma.mark.findMany.mockResolvedValue([
      { studentId: STUDENT, marksObtained: 90, maxMarks: 100 },
      { studentId: STUDENT, marksObtained: 90, maxMarks: 100 },
      { studentId: s2, marksObtained: 80, maxMarks: 100 },
      { studentId: s2, marksObtained: 80, maxMarks: 100 },
      { studentId: s3, marksObtained: 70, maxMarks: 100 },
      { studentId: s3, marksObtained: 70, maxMarks: 100 },
    ]);
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.reportCard.create.mockImplementation(async ({ data }: { data: { studentId: string; average: number; position: number } }) => ({
      ...base, id: `card-${data.studentId}`, studentId: data.studentId, average: data.average, position: data.position,
    }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await reportCardService.generate(SCHOOL, { termId: TERM }, ACTOR);
    expect(result).toHaveLength(3);
    expect(result.find((r) => r.studentId === STUDENT)).toMatchObject({ totalMarks: 180, average: 90, position: 1 });
    expect(result.find((r) => r.studentId === s2)).toMatchObject({ position: 2 });
    expect(result.find((r) => r.studentId === s3)).toMatchObject({ position: 3 });
  });

  it('dense-ranks ties to the same position', async () => {
    const s2 = '00000000-0000-0000-0000-000000000011';
    mocks.mockPrisma.mark.findMany.mockResolvedValue([
      { studentId: STUDENT, marksObtained: 90, maxMarks: 100 },
      { studentId: s2, marksObtained: 90, maxMarks: 100 },
    ]);
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.reportCard.create.mockImplementation(async ({ data }: { data: { studentId: string } }) => ({ ...base, studentId: data.studentId }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await reportCardService.generate(SCHOOL, { termId: TERM }, ACTOR);
    expect(result.every((r) => r.position === 1)).toBe(true);
  });

  it('upserts on regenerate instead of creating a duplicate', async () => {
    mocks.mockPrisma.mark.findMany.mockResolvedValue([{ studentId: STUDENT, marksObtained: 95, maxMarks: 100 }]);
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(base);
    mocks.mockPrisma.reportCard.update.mockResolvedValue({ ...base, totalMarks: 95, average: 95 });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await reportCardService.generate(SCHOOL, { termId: TERM }, ACTOR);
    expect(mocks.mockPrisma.reportCard.update).toHaveBeenCalled();
    expect(mocks.mockPrisma.reportCard.create).not.toHaveBeenCalled();
    expect(result).toHaveLength(1);
  });

  it('skips updating published cards on regenerate', async () => {
    mocks.mockPrisma.mark.findMany.mockResolvedValue([{ studentId: STUDENT, marksObtained: 95, maxMarks: 100 }]);
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue({ ...base, publishedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await reportCardService.generate(SCHOOL, { termId: TERM }, ACTOR);
    expect(result).toHaveLength(0);
    expect(mocks.mockPrisma.reportCard.update).not.toHaveBeenCalled();
  });

  it('rejects updates to published cards', async () => {
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue({ ...base, publishedAt: new Date() });
    await expect(reportCardService.update(SCHOOL, base.id, { teacherRemarks: 'x' }, ACTOR))
      .rejects.toMatchObject({ statusCode: 409, code: 'REPORT_CARD_PUBLISHED' });
  });

  it('rejects a class level from another school', async () => {
    mocks.mockPrisma.classLevel = { findFirst: vi.fn().mockResolvedValue(null) };
    await expect(reportCardService.create(SCHOOL, {
      studentId: STUDENT, termId: TERM, classLevelId: '00000000-0000-0000-0000-000000000099',
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'CLASS_LEVEL_NOT_FOUND' });
  });

  it('ranks students within their class level, not globally', async () => {
    const s2 = '00000000-0000-0000-0000-000000000011';
    const cl1 = '00000000-0000-0000-0000-000000000101';
    const cl2 = '00000000-0000-0000-0000-000000000102';
    mocks.mockPrisma.student.findMany.mockResolvedValue([
      { id: STUDENT, classLevelId: cl1 },
      { id: s2, classLevelId: cl2 },
    ]);
    mocks.mockPrisma.mark.findMany.mockResolvedValue([
      { studentId: STUDENT, marksObtained: 70, maxMarks: 100 },
      { studentId: s2, marksObtained: 95, maxMarks: 100 },
    ]);
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.reportCard.create.mockImplementation(async ({ data }: { data: { studentId: string; position: number; classLevelId: string } }) => ({
      ...base, studentId: data.studentId, position: data.position, classLevelId: data.classLevelId,
    }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await reportCardService.generate(SCHOOL, { termId: TERM }, ACTOR);
    expect(result.find((r) => r.studentId === STUDENT)).toMatchObject({ position: 1, classLevelId: cl1 });
    expect(result.find((r) => r.studentId === s2)).toMatchObject({ position: 1, classLevelId: cl2 });
  });

  it('publishes a card', async () => {
    mocks.mockPrisma.reportCard.findFirst.mockResolvedValue(base);
    mocks.mockPrisma.reportCard.update.mockResolvedValue({ ...base, publishedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await reportCardService.publish(SCHOOL, base.id, undefined, ACTOR);
    expect(result?.publishedAt).toBeInstanceOf(Date);
  });

  it('rejects term outside school', async () => {
    mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
    await expect(reportCardService.generate(SCHOOL, { termId: TERM }, ACTOR))
      .rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND' });
  });
});