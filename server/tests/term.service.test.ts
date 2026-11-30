import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    term: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    academicYear: {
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
import { termService } from '../src/modules/academic/term.service.js';
import { AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';
const TEST_ACADEMIC_YEAR_ID = '00000000-0000-0000-0000-000000000010';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseAcademicYear = {
  id: TEST_ACADEMIC_YEAR_ID,
  schoolId: TEST_SCHOOL_ID,
  name: '2024-2025',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  isCurrent: true,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

const baseTerm = {
  id: uuid(),
  academicYearId: TEST_ACADEMIC_YEAR_ID,
  name: 'Term 1',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-04-30'),
  isCurrent: true,
  createdAt: new Date('2024-01-01T08:00:00.000Z'),
  updatedAt: new Date('2024-01-01T08:00:00.000Z'),
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks(); // clear call history AND leftover mockResolvedValueOnce queues from prior tests
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('TermService', () => {
  describe('findAll', () => {
    it('returns paginated terms with default filters', async () => {
      const terms = [
        baseTerm,
        { ...baseTerm, id: uuid(), name: 'Term 2', isCurrent: false, startDate: new Date('2024-05-01'), endDate: new Date('2024-08-31') },
      ];
      mocks.mockPrisma.term.findMany.mockResolvedValue(terms);
      mocks.mockPrisma.term.count.mockResolvedValue(2);

      const result = await termService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.term.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { academicYear: { schoolId: TEST_SCHOOL_ID }, deletedAt: null },
          skip: 0,
          take: 20,
          orderBy: { startDate: 'desc' },
        }),
      );
    });

    it('applies academicYearId and isCurrent filters', async () => {
      const terms = [baseTerm];
      mocks.mockPrisma.term.findMany.mockResolvedValue(terms);
      mocks.mockPrisma.term.count.mockResolvedValue(1);

      await termService.findAll(TEST_SCHOOL_ID, { academicYearId: TEST_ACADEMIC_YEAR_ID, isCurrent: true });

      expect(mocks.mockPrisma.term.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            academicYear: { schoolId: TEST_SCHOOL_ID },
            deletedAt: null,
            academicYearId: TEST_ACADEMIC_YEAR_ID,
            isCurrent: true,
          },
        }),
      );
    });

    it('applies search filter on name', async () => {
      const terms = [baseTerm];
      mocks.mockPrisma.term.findMany.mockResolvedValue(terms);
      mocks.mockPrisma.term.count.mockResolvedValue(1);

      await termService.findAll(TEST_SCHOOL_ID, { search: 'Term 1' });

      expect(mocks.mockPrisma.term.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            academicYear: { schoolId: TEST_SCHOOL_ID },
            deletedAt: null,
            OR: [{ name: { contains: 'Term 1', mode: 'insensitive' } }],
          },
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns term when found in school and not soft-deleted', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm);

      const result = await termService.findById(TEST_SCHOOL_ID, baseTerm.id);

      expect(result).toEqual(baseTerm);
      expect(mocks.mockPrisma.term.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: baseTerm.id, academicYear: { schoolId: TEST_SCHOOL_ID }, deletedAt: null },
        }),
      );
    });

    it('returns null for non-existent or wrong-school term', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      const result = await termService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted term', async () => {
      // The service queries with deletedAt: null, so a soft-deleted term won't be found
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      const result = await termService.findById(TEST_SCHOOL_ID, baseTerm.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a term with valid data and writes audit log', async () => {
      const input = {
        name: 'Term 2',
        startDate: '2024-05-01',
        endDate: '2024-08-31',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        isCurrent: false,
      };
      const created = { ...baseTerm, ...input, id: uuid(), startDate: new Date(input.startDate), endDate: new Date(input.endDate) };

      // Call sequence: academicYear.findFirst (FK check) -> term.findFirst (dup check) -> term.updateMany (unset current if needed) -> term.create -> auditLog.create
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear); // FK check passes
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.term.updateMany.mockResolvedValue({ count: 0 });
      mocks.mockPrisma.term.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.name).toBe('Term 2');
      expect(result.isCurrent).toBe(false);
      expect(result.academicYearId).toBe(TEST_ACADEMIC_YEAR_ID);
      expect(mocks.mockPrisma.academicYear.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TEST_ACADEMIC_YEAR_ID, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.term.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ academicYearId: TEST_ACADEMIC_YEAR_ID, name: 'Term 2' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'Term',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('normalizes name by trimming whitespace', async () => {
      const input = {
        name: '  Term 2  ',
        startDate: '2024-05-01',
        endDate: '2024-08-31',
        academicYearId: TEST_ACADEMIC_YEAR_ID,
        isCurrent: false,
      };
      const created = { ...baseTerm, id: uuid(), name: 'Term 2' };

      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.term.updateMany.mockResolvedValue({ count: 0 });
      mocks.mockPrisma.term.create.mockResolvedValue(created);

      const result = await termService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.name).toBe('Term 2');
    });

    it('rejects invalid academicYearId (not in school or deleted) with 404', async () => {
      const input = {
        name: 'Term 2',
        startDate: '2024-05-01',
        endDate: '2024-08-31',
        academicYearId: '00000000-0000-0000-0000-000000000099',
        isCurrent: false,
      };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // FK check fails

      await expect(termService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'ACADEMIC_YEAR_NOT_FOUND',
      });
      expect(mocks.mockPrisma.term.create).not.toHaveBeenCalled();
    });

    it('rejects duplicate name in same academic year with 409 TERM_DUPLICATE', async () => {
      const input = { name: 'Term 1', startDate: '2024-05-01', endDate: '2024-08-31', academicYearId: TEST_ACADEMIC_YEAR_ID, isCurrent: false };
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(baseTerm); // duplicate found

      await expect(termService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'TERM_DUPLICATE',
      });
      expect(mocks.mockPrisma.term.create).not.toHaveBeenCalled();
    });

    it('unsets prior current term in same academic year when creating with isCurrent=true', async () => {
      const input = { name: 'Term 3', startDate: '2024-09-01', endDate: '2024-12-31', academicYearId: TEST_ACADEMIC_YEAR_ID, isCurrent: true };
      const created = { ...baseTerm, id: uuid(), name: 'Term 3', isCurrent: true };

      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(baseAcademicYear);
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.term.updateMany.mockResolvedValue({ count: 1 }); // unsets previous current
      mocks.mockPrisma.term.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);

      expect(result.isCurrent).toBe(true);
      expect(mocks.mockPrisma.term.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { academicYearId: TEST_ACADEMIC_YEAR_ID, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
    });
  });

  describe('update', () => {
    it('updates term fields and writes audit log', async () => {
      const existing = { ...baseTerm };
      const updated = { ...baseTerm, name: 'Term 1 Updated', isCurrent: false };

      // Call sequence: term.findFirst (existing) -> academicYear.findFirst (if academicYearId changed) -> term.findFirst (dup check) -> term.update -> auditLog.create
      mocks.mockPrisma.term.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null); // duplicate check passes
      mocks.mockPrisma.term.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.update(TEST_SCHOOL_ID, baseTerm.id, { name: 'Term 1 Updated', isCurrent: false }, TEST_ACTOR_ID);

      expect(result?.name).toBe('Term 1 Updated');
      expect(result?.isCurrent).toBe(false);
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Term',
            before: expect.objectContaining({ name: 'Term 1' }),
            after: expect.objectContaining({ name: 'Term 1 Updated' }),
          }),
        }),
      );
    });

    it('normalizes name to trimmed on update', async () => {
      const existing = { ...baseTerm };
      const updated = { ...baseTerm, name: 'Updated Name' };

      mocks.mockPrisma.term.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.term.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.update(TEST_SCHOOL_ID, baseTerm.id, { name: '  Updated Name  ' }, TEST_ACTOR_ID);
      expect(result?.name).toBe('Updated Name');
    });

    it('rejects duplicate name in same academic year on update with 409', async () => {
      const existing = { ...baseTerm };
      const duplicateTerm = { ...baseTerm, id: uuid(), name: 'Term 2' };

      mocks.mockPrisma.term.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(duplicateTerm); // duplicate check fails

      await expect(termService.update(TEST_SCHOOL_ID, baseTerm.id, { name: 'Term 2' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'TERM_DUPLICATE' });
    });

    it('validates academicYearId on update if provided', async () => {
      const existing = { ...baseTerm };
      mocks.mockPrisma.term.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null); // FK check fails

      await expect(termService.update(TEST_SCHOOL_ID, baseTerm.id, { academicYearId: '00000000-0000-0000-0000-000000000099' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'ACADEMIC_YEAR_NOT_FOUND' });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await termService.update(TEST_SCHOOL_ID, baseTerm.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted term', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await termService.update(TEST_SCHOOL_ID, baseTerm.id, { name: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('unsets other current terms in same academic year when changing isCurrent to true', async () => {
      const existing = { ...baseTerm, isCurrent: false };
      const updated = { ...baseTerm, isCurrent: true };

      mocks.mockPrisma.term.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null); // duplicate check (name not changed)
      mocks.mockPrisma.term.updateMany.mockResolvedValue({ count: 1 }); // unsets other current
      mocks.mockPrisma.term.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.update(TEST_SCHOOL_ID, baseTerm.id, { isCurrent: true }, TEST_ACTOR_ID);

      expect(result?.isCurrent).toBe(true);
      expect(mocks.mockPrisma.term.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { academicYearId: TEST_ACADEMIC_YEAR_ID, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
    });

    it('does not unset other current when isCurrent not changed to true', async () => {
      const existing = { ...baseTerm, isCurrent: true };
      const updated = { ...baseTerm, name: 'Updated Name' };

      mocks.mockPrisma.term.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.term.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      await termService.update(TEST_SCHOOL_ID, baseTerm.id, { name: 'Updated Name' }, TEST_ACTOR_ID);

      expect(mocks.mockPrisma.term.updateMany).not.toHaveBeenCalled();
    });

    it('unsets current in new academic year when moving term and setting isCurrent=true', async () => {
      const existing = { ...baseTerm, isCurrent: false };
      const updated = { ...baseTerm, academicYearId: '00000000-0000-0000-0000-000000000020', isCurrent: true };
      const newAcademicYear = { ...baseAcademicYear, id: '00000000-0000-0000-0000-000000000020' };

      mocks.mockPrisma.term.findFirst
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null); // dup check in new academic year
      mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(newAcademicYear); // FK check for new academicYearId
      mocks.mockPrisma.term.updateMany.mockResolvedValue({ count: 1 }); // unsets current in NEW academic year
      mocks.mockPrisma.term.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.update(TEST_SCHOOL_ID, baseTerm.id, { academicYearId: newAcademicYear.id, isCurrent: true }, TEST_ACTOR_ID);

      expect(result?.isCurrent).toBe(true);
      expect(result?.academicYearId).toBe(newAcademicYear.id);
      expect(mocks.mockPrisma.term.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { academicYearId: newAcademicYear.id, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
    });
  });

  describe('setCurrent', () => {
    it('sets specified term as current and unsets others in same academic year', async () => {
      const testId = uuid();
      const existing = { ...baseTerm, id: testId, isCurrent: false };
      const updated = { ...baseTerm, id: testId, isCurrent: true };

      mocks.mockPrisma.term.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.term.updateMany.mockResolvedValue({ count: 1 });
      mocks.mockPrisma.term.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.setCurrent(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result?.isCurrent).toBe(true);
      expect(mocks.mockPrisma.term.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { academicYearId: TEST_ACADEMIC_YEAR_ID, isCurrent: true },
          data: { isCurrent: false },
        }),
      );
      expect(mocks.mockPrisma.term.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: { isCurrent: true } }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Term',
            entityId: testId,
            before: expect.objectContaining({ isCurrent: false }),
            after: expect.objectContaining({ isCurrent: true }),
          }),
        }),
      );
    });

    it('returns null for non-existent or wrong-school term', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      const result = await termService.setCurrent(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted term', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      const result = await termService.setCurrent(TEST_SCHOOL_ID, baseTerm.id, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('soft deletes term and writes DELETE audit log', async () => {
      const testId = uuid();
      const existing = { ...baseTerm, id: testId };
      mocks.mockPrisma.term.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.term.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await termService.softDelete(TEST_SCHOOL_ID, testId, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.term.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: testId }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'DELETE',
            entity: 'Term',
            entityId: testId,
            before: existing,
            after: undefined,
          }),
        }),
      );
    });

    it('returns false for non-existent or wrong-school term', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      const result = await termService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted term', async () => {
      mocks.mockPrisma.term.findFirst.mockResolvedValue(null);

      const result = await termService.softDelete(TEST_SCHOOL_ID, baseTerm.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});