import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    staffAttendance: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    staff: { findFirst: vi.fn(), findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { staffAttendanceService } from '../src/modules/staff-attendance/staff-attendance.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const STAFF = '00000000-0000-0000-0000-000000000010';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseStaff = { id: STAFF, schoolId: SCHOOL, staffNumber: 'STAFF-001', deletedAt: null };
const baseRecord = {
  id: uuid(),
  schoolId: SCHOOL,
  staffId: STAFF,
  date: new Date('2024-01-15'),
  clockIn: '08:00',
  clockOut: '16:00',
  status: 'PRESENT',
  notes: null,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
});

describe('StaffAttendanceService', () => {
  describe('findAll', () => {
    it('scopes to school and applies filters', async () => {
      mocks.mockPrisma.staffAttendance.findMany.mockResolvedValue([baseRecord]);
      mocks.mockPrisma.staffAttendance.count.mockResolvedValue(1);

      const result = await staffAttendanceService.findAll(SCHOOL, {
        page: 1,
        limit: 20,
        staffId: STAFF,
        status: 'LATE',
        from: '2024-01-01',
        to: '2024-01-31',
      });

      expect(result.data).toHaveLength(1);
      expect(mocks.mockPrisma.staffAttendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            schoolId: SCHOOL,
            deletedAt: null,
            staffId: STAFF,
            status: 'LATE',
            date: { gte: new Date('2024-01-01'), lte: new Date('2024-01-31') },
          },
          orderBy: [{ date: 'desc' }, { id: 'asc' }],
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns null for missing/deleted/wrong-school', async () => {
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(null);
      expect(await staffAttendanceService.findById(SCHOOL, uuid())).toBeNull();
    });
  });

  describe('create', () => {
    it('creates with FK validation, audit, and clock times', async () => {
      const input = {
        staffId: STAFF,
        date: '2024-01-16',
        clockIn: '08:00',
        clockOut: '16:00',
        status: 'PRESENT' as const,
      };
      const created = { ...baseRecord, ...input, id: uuid(), date: new Date('2024-01-16') };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(baseStaff);
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(null);
      mocks.mockPrisma.staffAttendance.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffAttendanceService.create(SCHOOL, input, ACTOR);

      expect(result.status).toBe('PRESENT');
      expect(mocks.mockPrisma.staff.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: STAFF, schoolId: SCHOOL, deletedAt: null } }),
      );
      expect(mocks.mockPrisma.staffAttendance.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { schoolId: SCHOOL, staffId: STAFF, date: new Date('2024-01-16'), deletedAt: null },
        }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ action: 'CREATE', entity: 'StaffAttendance' }) }),
      );
    });

    it('rejects staff outside school with 404 STAFF_NOT_FOUND', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null);
      await expect(
        staffAttendanceService.create(SCHOOL, { staffId: uuid(), date: '2024-01-16', status: 'PRESENT' }, ACTOR),
      ).rejects.toMatchObject({ statusCode: 404, code: 'STAFF_NOT_FOUND' });
    });

    it('rejects invalid time range with 400 INVALID_TIME_RANGE', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(baseStaff);
      await expect(
        staffAttendanceService.create(SCHOOL, {
          staffId: STAFF,
          date: '2024-01-16',
          clockIn: '17:00',
          clockOut: '08:00',
          status: 'PRESENT',
        }, ACTOR),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_TIME_RANGE' });
      expect(mocks.mockPrisma.staffAttendance.create).not.toHaveBeenCalled();
    });

    it('rejects duplicate staff/date with 409 STAFF_ATTENDANCE_DUPLICATE', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(baseStaff);
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(baseRecord);
      await expect(
        staffAttendanceService.create(SCHOOL, { staffId: STAFF, date: '2024-01-15', status: 'PRESENT' }, ACTOR),
      ).rejects.toMatchObject({ statusCode: 409, code: 'STAFF_ATTENDANCE_DUPLICATE' });
    });
  });

  describe('createBulk', () => {
    const bulk = {
      date: '2024-01-17',
      entries: [
        { staffId: STAFF, status: 'PRESENT' as const },
        { staffId: '00000000-0000-0000-0000-000000000011', status: 'ABSENT' as const },
      ],
    };

    it('creates all rows with one audit log each', async () => {
      const staff2 = { ...baseStaff, id: bulk.entries[1].staffId };
      mocks.mockPrisma.staff.findMany.mockResolvedValue([baseStaff, staff2]);
      mocks.mockPrisma.staffAttendance.findMany.mockResolvedValue([]);
      mocks.mockPrisma.staffAttendance.create.mockResolvedValue(baseRecord);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffAttendanceService.createBulk(SCHOOL, bulk, ACTOR);
      expect(result).toHaveLength(2);
      expect(mocks.mockPrisma.staffAttendance.create).toHaveBeenCalledTimes(2);
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledTimes(2);
    });

    it('rejects duplicate staff inside batch with 409 + details', async () => {
      const dupBulk = {
        date: bulk.date,
        entries: [
          { staffId: STAFF, status: 'PRESENT' as const },
          { staffId: STAFF, status: 'ABSENT' as const },
        ],
      };
      await expect(staffAttendanceService.createBulk(SCHOOL, dupBulk, ACTOR)).rejects.toMatchObject({
        statusCode: 409,
        code: 'STAFF_ATTENDANCE_DUPLICATE',
        details: { entries: ['1'] },
      });
      expect(mocks.mockPrisma.staffAttendance.create).not.toHaveBeenCalled();
    });

    it('rejects whole batch when a staff member is unknown', async () => {
      mocks.mockPrisma.staff.findMany.mockResolvedValue([baseStaff]);
      await expect(staffAttendanceService.createBulk(SCHOOL, bulk, ACTOR)).rejects.toMatchObject({
        statusCode: 404,
        code: 'STAFF_NOT_FOUND',
        details: { entries: ['1'] },
      });
      expect(mocks.mockPrisma.staffAttendance.create).not.toHaveBeenCalled();
    });

    it('rejects whole batch when a staff member already has a record', async () => {
      mocks.mockPrisma.staff.findMany.mockResolvedValue([baseStaff, { ...baseStaff, id: bulk.entries[1].staffId }]);
      mocks.mockPrisma.staffAttendance.findMany.mockResolvedValue([baseRecord]);
      await expect(staffAttendanceService.createBulk(SCHOOL, bulk, ACTOR)).rejects.toMatchObject({
        statusCode: 409,
        code: 'STAFF_ATTENDANCE_DUPLICATE',
      });
      expect(mocks.mockPrisma.staffAttendance.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates and writes audit log', async () => {
      const updated = { ...baseRecord, status: 'LATE' };
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(baseRecord);
      mocks.mockPrisma.staffAttendance.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffAttendanceService.update(SCHOOL, baseRecord.id, { status: 'LATE' }, ACTOR);
      expect(result?.status).toBe('LATE');
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ action: 'UPDATE', entity: 'StaffAttendance' }) }),
      );
    });

    it('validates resulting clock range on update', async () => {
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(baseRecord);
      await expect(
        staffAttendanceService.update(SCHOOL, baseRecord.id, { clockIn: '17:00', clockOut: '16:00' }, ACTOR),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_TIME_RANGE' });
    });

    it('returns null for missing/deleted record', async () => {
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(null);
      expect(await staffAttendanceService.update(SCHOOL, baseRecord.id, { status: 'ABSENT' }, ACTOR)).toBeNull();
    });
  });

  describe('softDelete', () => {
    it('sets deletedAt and writes DELETE audit log', async () => {
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(baseRecord);
      mocks.mockPrisma.staffAttendance.update.mockResolvedValue({ ...baseRecord, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffAttendanceService.softDelete(SCHOOL, baseRecord.id, ACTOR);
      expect(result).toBe(true);
      expect(mocks.mockPrisma.staffAttendance.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseRecord.id }, data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
      );
    });

    it('returns false for missing record', async () => {
      mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue(null);
      expect(await staffAttendanceService.softDelete(SCHOOL, uuid(), ACTOR)).toBe(false);
    });
  });
});