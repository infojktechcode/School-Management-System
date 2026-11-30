import { Prisma, AuditAction } from '@prisma/client';
import type {
  CreateStaffAttendanceDto,
  BulkStaffAttendanceDto,
  UpdateStaffAttendanceDto,
  StaffAttendanceQueryDto,
} from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

type DbClient = Pick<typeof prisma, 'staff' | 'staffAttendance'>;

export class StaffAttendanceService {
  async findAll(schoolId: string, query: StaffAttendanceQueryDto) {
    const { page = 1, limit = 20, staffId, status, from, to } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.StaffAttendanceWhereInput = {
      schoolId,
      deletedAt: null,
      ...(staffId && { staffId }),
      ...(status && { status }),
      ...((from || to) && {
        date: {
          ...(from && { gte: new Date(from) }),
          ...(to && { lte: new Date(to) }),
        },
      }),
    };

    const [data, total] = await Promise.all([
      prisma.staffAttendance.findMany({ where, skip, take: limit, orderBy: [{ date: 'desc' }, { id: 'asc' }] }),
      prisma.staffAttendance.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.staffAttendance.findFirst({ where: { id, schoolId, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateStaffAttendanceDto, actorId: string, ip?: string) {
    await this.validateStaff(schoolId, data.staffId);
    const date = new Date(data.date);
    this.validateTimes(data.clockIn, data.clockOut);
    await this.checkDuplicate(schoolId, data.staffId, date);

    return await prisma.$transaction(async (tx) => {
      const record = await tx.staffAttendance.create({
        data: {
          schoolId,
          staffId: data.staffId,
          date,
          clockIn: data.clockIn ?? null,
          clockOut: data.clockOut ?? null,
          status: data.status ?? 'PRESENT',
          notes: data.notes?.trim() || null,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'StaffAttendance',
        entityId: record.id,
        after: record,
        ipAddress: ip,
      });
      return record;
    });
  }

  async createBulk(schoolId: string, data: BulkStaffAttendanceDto, actorId: string, ip?: string) {
    const date = new Date(data.date);
    const staffIds = data.entries.map((e) => e.staffId);

    const seen = new Set<string>();
    const inBatchDuplicates = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => {
        if (seen.has(e.staffId)) return true;
        seen.add(e.staffId);
        return false;
      })
      .map(({ index }) => index);
    if (inBatchDuplicates.length > 0) {
      this.fail(409, 'STAFF_ATTENDANCE_DUPLICATE', 'Duplicate staff member in batch', inBatchDuplicates.map(String));
    }

    for (const entry of data.entries) {
      this.validateTimes(entry.clockIn, entry.clockOut);
    }

    const staff = await prisma.staff.findMany({
      where: { schoolId, deletedAt: null, id: { in: staffIds } },
    });
    const found = new Set(staff.map((s) => s.id));
    const missing = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => !found.has(e.staffId))
      .map(({ index }) => index);
    if (missing.length > 0) this.fail(404, 'STAFF_NOT_FOUND', 'One or more staff members not found', missing.map(String));

    const existing = await prisma.staffAttendance.findMany({
      where: { schoolId, date, deletedAt: null, staffId: { in: staffIds } },
    });
    const existingIds = new Set(existing.map((r) => r.staffId));
    const duplicates = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => existingIds.has(e.staffId))
      .map(({ index }) => index);
    if (duplicates.length > 0) {
      this.fail(409, 'STAFF_ATTENDANCE_DUPLICATE', 'Attendance already recorded for one or more staff', duplicates.map(String));
    }

    return await prisma.$transaction(async (tx) => {
      const results: Prisma.StaffAttendanceGetPayload<object>[] = [];
      for (const entry of data.entries) {
        const record = await tx.staffAttendance.create({
          data: {
            schoolId,
            staffId: entry.staffId,
            date,
            clockIn: entry.clockIn ?? null,
            clockOut: entry.clockOut ?? null,
            status: entry.status ?? 'PRESENT',
            notes: entry.notes?.trim() || null,
          },
        });
        results.push(record);
        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: 'CREATE',
          entity: 'StaffAttendance',
          entityId: record.id,
          after: record,
          ipAddress: ip,
        });
      }
      return results;
    });
  }

  async update(schoolId: string, id: string, data: UpdateStaffAttendanceDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.staffAttendance.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const clockIn = data.clockIn !== undefined ? data.clockIn : before.clockIn;
      const clockOut = data.clockOut !== undefined ? data.clockOut : before.clockOut;
      this.validateTimes(clockIn, clockOut);

      const updateData: Prisma.StaffAttendanceUpdateInput = {};
      if (data.clockIn !== undefined) updateData.clockIn = data.clockIn;
      if (data.clockOut !== undefined) updateData.clockOut = data.clockOut;
      if (data.status !== undefined) updateData.status = data.status;
      if (data.notes !== undefined) updateData.notes = data.notes?.trim() || null;

      if (Object.keys(updateData).length === 0) return before;

      const record = await tx.staffAttendance.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'StaffAttendance',
        entityId: id,
        before,
        after: record,
        ipAddress: ip,
      });
      return record;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.staffAttendance.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;

      await tx.staffAttendance.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'StaffAttendance',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  private async validateStaff(schoolId: string, staffId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const staff = await client.staff.findFirst({ where: { id: staffId, schoolId, deletedAt: null } });
    if (!staff) this.fail(404, 'STAFF_NOT_FOUND', 'Staff member not found in this school');
  }

  private async checkDuplicate(schoolId: string, staffId: string, date: Date, tx?: DbClient) {
    const client = tx ?? prisma;
    const existing = await client.staffAttendance.findFirst({
      where: { schoolId, staffId, date, deletedAt: null },
    });
    if (existing) this.fail(409, 'STAFF_ATTENDANCE_DUPLICATE', 'Attendance already recorded for this staff member on this date');
  }

  private validateTimes(clockIn: string | null | undefined, clockOut: string | null | undefined) {
    if (clockIn && clockOut && clockIn >= clockOut) {
      this.fail(400, 'INVALID_TIME_RANGE', 'clockIn must be before clockOut');
    }
  }

  private fail(
    statusCode: number,
    code: string,
    message: string,
    entries?: string[],
  ): never {
    const err = new Error(message) as Error & {
      statusCode: number;
      code: string;
      details?: Record<string, string[]>;
    };
    err.statusCode = statusCode;
    err.code = code;
    if (entries) err.details = { entries };
    throw err;
  }

  private async writeAuditLog(
    tx: any,
    log: {
      schoolId: string;
      userId: string;
      action: AuditAction;
      entity: string;
      entityId: string;
      before?: unknown;
      after?: unknown;
      ipAddress?: string;
    },
  ) {
    await tx.auditLog.create({
      data: {
        ...log,
        before: log.before as Prisma.InputJsonValue | undefined,
        after: log.after as Prisma.InputJsonValue | undefined,
      },
    });
  }
}

export const staffAttendanceService = new StaffAttendanceService();