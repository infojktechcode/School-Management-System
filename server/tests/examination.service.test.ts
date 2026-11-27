import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    examination: {
      findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(),
    },
    academicYear: { findFirst: vi.fn() },
    term: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { examinationService } from '../src/modules/examination/examination.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const YEAR = '00000000-0000-0000-0000-000000000010';
const TERM = '00000000-0000-0000-0000-000000000020';

const baseExam = {
  id: '00000000-0000-0000-0000-000000000030',
  schoolId: SCHOOL,
  name: 'End Term Exam',
  examType: 'END_TERM',
  academicYearId: YEAR,
  termId: TERM,
  startDate: new Date('2024-03-01'),
  endDate: new Date('2024-03-15'),
  isPublished: false,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
});

describe('ExaminationService', () => {
  it('lists with school scope and filters', async () => {
    mocks.mockPrisma.examination.findMany.mockResolvedValue([baseExam]);
    mocks.mockPrisma.examination.count.mockResolvedValue(1);
    const result = await examinationService.findAll(SCHOOL, { page: 1, limit: 20, termId: TERM });
    expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    expect(mocks.mockPrisma.examination.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { schoolId: SCHOOL, deletedAt: null, termId: TERM } }),
    );
  });

  it('creates with FK validation, duplicate check and audit log', async () => {
    const input = {
      name: 'End Term Exam', examType: 'END_TERM' as const, academicYearId: YEAR, termId: TERM,
      startDate: '2024-03-01', endDate: '2024-03-15',
    };
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: YEAR });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: TERM });
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.examination.create.mockResolvedValue(baseExam);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await examinationService.create(SCHOOL, input, ACTOR);
    expect(result.name).toBe('End Term Exam');
    expect(mocks.mockPrisma.examination.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL, termId: TERM, name: 'End Term Exam', deletedAt: null }) }),
    );
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'CREATE', entity: 'Examination' }) }),
    );
  });

  it('rejects term from a different academic year', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: YEAR });
    mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
    await expect(examinationService.create(SCHOOL, {
      name: 'X', examType: 'CAT', academicYearId: YEAR, termId: TERM,
      startDate: '2024-03-01', endDate: '2024-03-15',
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR' });
  });

  it('rejects duplicate name in same term with 409', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: YEAR });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: TERM });
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    await expect(examinationService.create(SCHOOL, {
      name: 'End Term Exam', examType: 'END_TERM', academicYearId: YEAR, termId: TERM,
      startDate: '2024-03-01', endDate: '2024-03-15',
    }, ACTOR)).rejects.toMatchObject({ statusCode: 409, code: 'EXAMINATION_DUPLICATE' });
  });

  it('rejects reversed date range with 400', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: YEAR });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: TERM });
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(null);
    await expect(examinationService.create(SCHOOL, {
      name: 'X', examType: 'CAT', academicYearId: YEAR, termId: TERM,
      startDate: '2024-03-15', endDate: '2024-03-01',
    }, ACTOR)).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_DATE_RANGE' });
  });

  it('validates existing term when academicYearId changes', async () => {
    const newYear = '00000000-0000-0000-0000-000000000011';
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: newYear });
    mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
    await expect(examinationService.update(SCHOOL, baseExam.id, { academicYearId: newYear }, ACTOR))
      .rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR' });
  });

  it('toggles published state', async () => {
    const updated = { ...baseExam, isPublished: true };
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.examination.update.mockResolvedValue(updated);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await examinationService.setPublished(SCHOOL, baseExam.id, true, ACTOR);
    expect(result?.isPublished).toBe(true);
  });

  it('soft deletes with audit log', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue(baseExam);
    mocks.mockPrisma.examination.update.mockResolvedValue({ ...baseExam, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await examinationService.softDelete(SCHOOL, baseExam.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'DELETE', entity: 'Examination' }) }),
    );
  });
});