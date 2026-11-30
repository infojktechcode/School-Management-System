import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    feeCategory: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    feeStructure: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    classLevel: { findFirst: vi.fn() },
    academicYear: { findFirst: vi.fn() },
    term: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { feeCategoryService } from '../src/modules/finance/fee-category.service.js';
import { feeStructureService } from '../src/modules/finance/fee-structure.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const OTHER_SCHOOL = '00000000-0000-0000-0000-000000000009';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const UUID = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

const category = {
  id: UUID(10),
  schoolId: SCHOOL,
  name: 'Tuition',
  description: null,
  isMandatory: true,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(
    async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma),
  );
});

describe('FeeCategoryService', () => {
  it('lists scoped to school with deletedAt null', async () => {
    mocks.mockPrisma.feeCategory.findMany.mockResolvedValue([category]);
    mocks.mockPrisma.feeCategory.count.mockResolvedValue(1);
    const result = await feeCategoryService.findAll(SCHOOL, { page: 1, limit: 20 });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.feeCategory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL, deletedAt: null }) }),
    );
  });

  it('rejects duplicate name in same school with 409', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(category);
    await expect(feeCategoryService.create(SCHOOL, { name: 'Tuition' }, ACTOR))
      .rejects.toMatchObject({ statusCode: 409, code: 'FEE_CATEGORY_DUPLICATE' });
    expect(mocks.mockPrisma.feeCategory.create).not.toHaveBeenCalled();
  });

  it('creates a category with audit log in one transaction', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.feeCategory.create.mockResolvedValue(category);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    await feeCategoryService.create(SCHOOL, { name: 'Tuition' }, ACTOR);
    expect(mocks.mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ schoolId: SCHOOL, entity: 'FeeCategory', action: 'CREATE' }),
      }),
    );
  });

  it('soft deletes a category', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(category);
    mocks.mockPrisma.feeCategory.update.mockResolvedValue({ ...category, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await feeCategoryService.softDelete(SCHOOL, category.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.feeCategory.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
    );
  });

  it('returns null for another school\'s category', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(null);
    expect(await feeCategoryService.findById(OTHER_SCHOOL, category.id)).toBeNull();
    expect(mocks.mockPrisma.feeCategory.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: OTHER_SCHOOL, deletedAt: null }) }),
    );
  });
});

const structure = {
  id: UUID(20),
  schoolId: SCHOOL,
  feeCategoryId: UUID(10),
  classLevelId: null,
  academicYearId: UUID(30),
  termId: null,
  amount: 15000,
  deletedAt: null,
};

describe('FeeStructureService', () => {
  it('rejects a fee category from another school with 404', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(null);
    await expect(
      feeStructureService.create(SCHOOL, { feeCategoryId: UUID(10), academicYearId: UUID(30), amount: 1000 }, ACTOR),
    ).rejects.toMatchObject({ statusCode: 404, code: 'FEE_CATEGORY_NOT_FOUND' });
    expect(mocks.mockPrisma.feeStructure.create).not.toHaveBeenCalled();
  });

  it('rejects an academic year from another school with 404', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(category);
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);
    await expect(
      feeStructureService.create(SCHOOL, { feeCategoryId: UUID(10), academicYearId: UUID(30), amount: 1000 }, ACTOR),
    ).rejects.toMatchObject({ statusCode: 404, code: 'ACADEMIC_YEAR_NOT_FOUND' });
  });

  it('rejects a term that belongs to a different academic year', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(category);
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
    await expect(
      feeStructureService.create(
        SCHOOL,
        { feeCategoryId: UUID(10), academicYearId: UUID(30), termId: UUID(31), amount: 1000 },
        ACTOR,
      ),
    ).rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND' });
    expect(mocks.mockPrisma.term.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: UUID(31), academicYearId: UUID(30), deletedAt: null }),
      }),
    );
  });

  it('rejects a class level from another school with 404', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(category);
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.classLevel.findFirst.mockResolvedValue(null);
    await expect(
      feeStructureService.create(
        SCHOOL,
        { feeCategoryId: UUID(10), academicYearId: UUID(30), classLevelId: UUID(32), amount: 1000 },
        ACTOR,
      ),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CLASS_LEVEL_NOT_FOUND' });
  });

  it('creates a structure with audit log after all FK checks pass', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(category);
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.classLevel.findFirst.mockResolvedValue({ id: UUID(32), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.feeStructure.create.mockResolvedValue(structure);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    await feeStructureService.create(
      SCHOOL,
      { feeCategoryId: UUID(10), academicYearId: UUID(30), termId: UUID(31), classLevelId: UUID(32), amount: 15000 },
      ACTOR,
    );
    expect(mocks.mockPrisma.feeStructure.create).toHaveBeenCalled();
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entity: 'FeeStructure', action: 'CREATE' }),
      }),
    );
  });

  it('soft deletes a structure', async () => {
    mocks.mockPrisma.feeStructure.findFirst.mockResolvedValue(structure);
    mocks.mockPrisma.feeStructure.update.mockResolvedValue({ ...structure, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await feeStructureService.softDelete(SCHOOL, structure.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.feeStructure.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
    );
  });

  it('lists structures scoped to school and optional filters', async () => {
    mocks.mockPrisma.feeStructure.findMany.mockResolvedValue([structure]);
    mocks.mockPrisma.feeStructure.count.mockResolvedValue(1);
    const result = await feeStructureService.findAll(SCHOOL, {
      page: 1,
      limit: 20,
      academicYearId: UUID(30),
      termId: UUID(31),
    });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.feeStructure.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          schoolId: SCHOOL,
          deletedAt: null,
          academicYearId: UUID(30),
          termId: UUID(31),
        }),
      }),
    );
  });
});
