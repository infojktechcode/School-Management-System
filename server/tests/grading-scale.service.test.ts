import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    gradingScale: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    gradingSystem: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { gradingScaleService } from '../src/modules/grading/grading-scale.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const SYSTEM = '00000000-0000-0000-0000-000000000010';

const base = {
  id: '00000000-0000-0000-0000-000000000020',
  gradingSystemId: SYSTEM,
  gradeName: 'A',
  minMarks: 80,
  maxMarks: 100,
  points: 12,
  remarks: null,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
  mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue({ id: SYSTEM, schoolId: SCHOOL, deletedAt: null });
  mocks.mockPrisma.gradingScale.findFirst.mockResolvedValue(null);
});

describe('GradingScaleService', () => {
  it('lists scoped through grading system', async () => {
    mocks.mockPrisma.gradingScale.findMany.mockResolvedValue([base]);
    mocks.mockPrisma.gradingScale.count.mockResolvedValue(1);
    const result = await gradingScaleService.findAll(SCHOOL, { page: 1, limit: 20 });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.gradingScale.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null, gradingSystem: { schoolId: SCHOOL, deletedAt: null } } }),
    );
  });

  it('creates a scale with audit log', async () => {
    mocks.mockPrisma.gradingScale.create.mockResolvedValue(base);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    const result = await gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'A', minMarks: 80, maxMarks: 100, points: 12,
    }, ACTOR);
    expect(result.gradeName).toBe('A');
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'CREATE', entity: 'GradingScale' }) }),
    );
  });

  it('rejects overlapping ranges with 409 GRADING_SCALE_OVERLAP', async () => {
    mocks.mockPrisma.gradingScale.findFirst.mockResolvedValue(base);
    await expect(gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'A-', minMarks: 78, maxMarks: 85, points: 11,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 409, code: 'GRADING_SCALE_OVERLAP' });
    expect(mocks.mockPrisma.gradingScale.create).not.toHaveBeenCalled();
  });

  it('allows adjacent non-overlapping ranges', async () => {
    mocks.mockPrisma.gradingScale.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.gradingScale.create.mockResolvedValue({ ...base, gradeName: 'A-', minMarks: 75, maxMarks: 79 });
    const result = await gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'A-', minMarks: 75, maxMarks: 79, points: 11,
    }, ACTOR);
    expect(result.gradeName).toBe('A-');
  });

  it('rejects duplicate grade name with 409', async () => {
    // overlap probe returns null, duplicate probe returns existing
    mocks.mockPrisma.gradingScale.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(base);
    await expect(gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'A', minMarks: 70, maxMarks: 74, points: 10,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 409, code: 'GRADING_SCALE_DUPLICATE' });
  });

  it('pins the overlap predicate (lte/gte, inclusive)', async () => {
    mocks.mockPrisma.gradingScale.create.mockResolvedValue(base);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    await gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'A-', minMarks: 75, maxMarks: 79, points: 11,
    }, ACTOR);
    expect(mocks.mockPrisma.gradingScale.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          gradingSystemId: SYSTEM,
          AND: [{ minMarks: { lte: 79 } }, { maxMarks: { gte: 75 } }],
        }),
      }),
    );
  });

  it('rejects renaming to an existing grade name with 409', async () => {
    // existing lookup, overlap probe (self excluded), duplicate-name probe
    mocks.mockPrisma.gradingScale.findFirst
      .mockResolvedValueOnce(base)
      .mockResolvedValueOnce({ ...base, id: 'other' }) // duplicate grade name
      .mockResolvedValueOnce(null);                    // overlap probe
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    await expect(gradingScaleService.update(SCHOOL, base.id, { gradeName: 'B' }, ACTOR))
      .rejects.toMatchObject({ statusCode: 409, code: 'GRADING_SCALE_DUPLICATE' });
  });

  it('rejects reversed range with 400', async () => {
    await expect(gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'X', minMarks: 90, maxMarks: 80, points: 1,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_GRADE_RANGE' });
  });

  it('rejects system outside school', async () => {
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue(null);
    await expect(gradingScaleService.create(SCHOOL, {
      gradingSystemId: SYSTEM, gradeName: 'A', minMarks: 80, maxMarks: 100, points: 12,
    }, ACTOR)).rejects.toMatchObject({ statusCode: 404, code: 'GRADING_SYSTEM_NOT_FOUND' });
  });

  it('soft deletes with audit log', async () => {
    mocks.mockPrisma.gradingScale.findFirst.mockResolvedValue(base);
    mocks.mockPrisma.gradingScale.update.mockResolvedValue({ ...base, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await gradingScaleService.softDelete(SCHOOL, base.id, ACTOR)).toBe(true);
  });
});