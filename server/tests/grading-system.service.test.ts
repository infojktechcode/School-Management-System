import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    gradingSystem: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { gradingSystemService } from '../src/modules/grading/grading-system.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const base = {
  id: '00000000-0000-0000-0000-000000000010',
  schoolId: SCHOOL,
  name: 'KCSE',
  isDefault: true,
  isCbc: false,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
});

describe('GradingSystemService', () => {
  it('lists scoped to school', async () => {
    mocks.mockPrisma.gradingSystem.findMany.mockResolvedValue([base]);
    mocks.mockPrisma.gradingSystem.count.mockResolvedValue(1);
    const result = await gradingSystemService.findAll(SCHOOL, { page: 1, limit: 20 });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.gradingSystem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { schoolId: SCHOOL, deletedAt: null } }),
    );
  });

  it('rejects duplicate name with 409', async () => {
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue(base);
    await expect(gradingSystemService.create(SCHOOL, { name: 'KCSE' }, ACTOR))
      .rejects.toMatchObject({ statusCode: 409, code: 'GRADING_SYSTEM_DUPLICATE' });
    expect(mocks.mockPrisma.gradingSystem.create).not.toHaveBeenCalled();
  });

  it('unsets other defaults when creating a new default', async () => {
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.gradingSystem.create.mockResolvedValue({ ...base, name: 'CBC', isDefault: true });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    await gradingSystemService.create(SCHOOL, { name: 'CBC', isDefault: true }, ACTOR);
    expect(mocks.mockPrisma.gradingSystem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { schoolId: SCHOOL, isDefault: true, deletedAt: null }, data: { isDefault: false } }),
    );
  });

  it('setDefault unsets other defaults', async () => {
    const other = { ...base, id: '00000000-0000-0000-0000-000000000011', isDefault: true };
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue({ ...base, isDefault: false });
    mocks.mockPrisma.gradingSystem.update.mockResolvedValue(base);
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    await gradingSystemService.setDefault(SCHOOL, base.id, ACTOR);
    expect(mocks.mockPrisma.gradingSystem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL, isDefault: true, NOT: { id: base.id } }) }),
    );
  });

  it('soft deletes and clears default', async () => {
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue(base);
    mocks.mockPrisma.gradingSystem.update.mockResolvedValue({ ...base, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await gradingSystemService.softDelete(SCHOOL, base.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.gradingSystem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deletedAt: expect.any(Date), isDefault: false }) }),
    );
  });
});