import { Prisma, AuditAction } from '@prisma/client';
import type {
  CreateAttendanceDto,
  BulkAttendanceDto,
  UpdateAttendanceDto,
  AttendanceQueryDto,
} from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

type DbClient = Pick<typeof prisma, 'student' | 'classLevel' | 'term' | 'attendance'>;

export class AttendanceService {
  async findAll(schoolId: string, query: AttendanceQueryDto) {
    const { page = 1, limit = 20, studentId, classLevelId, termId, status, from, to } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.AttendanceWhereInput = {
      schoolId,
      deletedAt: null,
      ...(studentId && { studentId }),
      ...(classLevelId && { classLevelId }),
      ...(termId && { termId }),
      ...(status && { status }),
      ...((from || to) && {
        date: {
          ...(from && { gte: new Date(from) }),
          ...(to && { lte: new Date(to) }),
        },
      }),
    };

    const [data, total] = await Promise.all([
      prisma.attendance.findMany({ where, skip, take: limit, orderBy: { date: 'desc' } }),
      prisma.attendance.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.attendance.findFirst({
      where: { id, schoolId, deletedAt: null },
    });
  }

  async create(schoolId: string, data: CreateAttendanceDto, actorId: string, ip?: string) {
    await this.validateStudent(schoolId, data.studentId);
    await this.validateClassLevel(schoolId, data.classLevelId);
    await this.validateTerm(schoolId, data.termId);

    const date = new Date(data.date);
    await this.checkDuplicate(schoolId, data.studentId, date);

    return await prisma.$transaction(async (tx) => {
      const attendance = await tx.attendance.create({
        data: {
          schoolId,
          studentId: data.studentId,
          classLevelId: data.classLevelId,
          termId: data.termId,
          date,
          status: data.status,
          remarks: data.remarks?.trim() || null,
          recordedBy: actorId,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Attendance',
        entityId: attendance.id,
        after: attendance,
        ipAddress: ip,
      });

      return attendance;
    });
  }

  async createBulk(schoolId: string, data: BulkAttendanceDto, actorId: string, ip?: string) {
    await this.validateClassLevel(schoolId, data.classLevelId);
    await this.validateTerm(schoolId, data.termId);

    const date = new Date(data.date);
    const studentIds = data.entries.map((e) => e.studentId);

    // Reject repeated students within the batch before any write (or DB P2002).
    const seen = new Set<string>();
    const inBatchDuplicates = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => {
        if (seen.has(e.studentId)) return true;
        seen.add(e.studentId);
        return false;
      })
      .map(({ index }) => index);
    if (inBatchDuplicates.length > 0) {
      const err = new Error('Duplicate student in attendance batch') as Error & {
        statusCode?: number;
        code?: string;
        details?: Record<string, string[]>;
      };
      err.statusCode = 409;
      err.code = 'ATTENDANCE_DUPLICATE';
      err.details = { entries: inBatchDuplicates.map(String) };
      throw err;
    }

    // Validate every student in one query; report all offending indexes.
    const students = await prisma.student.findMany({
      where: { schoolId, deletedAt: null, id: { in: studentIds } },
    });
    const foundIds = new Set(students.map((s) => s.id));
    const missingIndexes = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => !foundIds.has(e.studentId))
      .map(({ index }) => index);
    if (missingIndexes.length > 0) {
      const err = new Error('One or more students were not found in this school') as Error & {
        statusCode?: number;
        code?: string;
        details?: Record<string, string[]>;
      };
      err.statusCode = 404;
      err.code = 'STUDENT_NOT_FOUND';
      err.details = { entries: missingIndexes.map(String) };
      throw err;
    }

    // Validate all duplicates in one query; reject whole batch on any conflict.
    const existing = await prisma.attendance.findMany({
      where: { schoolId, date, deletedAt: null, studentId: { in: studentIds } },
    });
    const existingIds = new Set(existing.map((a) => a.studentId));
    const duplicateIndexes = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => existingIds.has(e.studentId))
      .map(({ index }) => index);
    if (duplicateIndexes.length > 0) {
      const err = new Error('Attendance already recorded for one or more students on this date') as Error & {
        statusCode?: number;
        code?: string;
        details?: Record<string, string[]>;
      };
      err.statusCode = 409;
      err.code = 'ATTENDANCE_DUPLICATE';
      err.details = { entries: duplicateIndexes.map(String) };
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      const results: Prisma.AttendanceGetPayload<object>[] = [];
      for (const entry of data.entries) {
        const attendance = await tx.attendance.create({
          data: {
            schoolId,
            studentId: entry.studentId,
            classLevelId: data.classLevelId,
            termId: data.termId,
            date,
            status: entry.status,
            remarks: entry.remarks?.trim() || null,
            recordedBy: actorId,
          },
        });
        results.push(attendance);
        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: 'CREATE',
          entity: 'Attendance',
          entityId: attendance.id,
          after: attendance,
          ipAddress: ip,
        });
      }
      return results;
    });
  }

  async update(schoolId: string, id: string, data: UpdateAttendanceDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.attendance.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.AttendanceUpdateInput = {};
      if (data.status !== undefined) updateData.status = data.status;
      if (data.remarks !== undefined) updateData.remarks = data.remarks?.trim() || null;
      if (data.classLevelId !== undefined && data.classLevelId !== before.classLevelId) {
        await this.validateClassLevel(schoolId, data.classLevelId, tx);
        updateData.classLevel = { connect: { id: data.classLevelId } };
      }
      if (data.termId !== undefined && data.termId !== before.termId) {
        await this.validateTerm(schoolId, data.termId, tx);
        updateData.term = { connect: { id: data.termId } };
      }
      updateData.recordedBy = actorId;

      const attendance = await tx.attendance.update({ where: { id }, data: updateData });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Attendance',
        entityId: id,
        before,
        after: attendance,
        ipAddress: ip,
      });

      return attendance;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.attendance.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;

      await tx.attendance.update({ where: { id }, data: { deletedAt: new Date() } });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Attendance',
        entityId: id,
        before,
        ipAddress: ip,
      });

      return true;
    });
  }

  private async validateStudent(schoolId: string, studentId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const student = await client.student.findFirst({ where: { id: studentId, schoolId, deletedAt: null } });
    if (!student) this.fail(404, 'STUDENT_NOT_FOUND', 'Student not found in this school');
  }

  private async validateClassLevel(schoolId: string, classLevelId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const classLevel = await client.classLevel.findFirst({ where: { id: classLevelId, schoolId, deletedAt: null } });
    if (!classLevel) this.fail(404, 'CLASS_LEVEL_NOT_FOUND', 'Class level not found in this school');
  }

  private async validateTerm(schoolId: string, termId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const term = await client.term.findFirst({ where: { id: termId, academicYear: { schoolId }, deletedAt: null } });
    if (!term) this.fail(404, 'TERM_NOT_FOUND', 'Term not found in this school');
  }

  private async checkDuplicate(schoolId: string, studentId: string, date: Date, tx?: DbClient) {
    const client = tx ?? prisma;
    const existing = await client.attendance.findFirst({
      where: { schoolId, studentId, date, deletedAt: null },
    });
    if (existing) this.fail(409, 'ATTENDANCE_DUPLICATE', 'Attendance already recorded for this student on this date');
  }

  private fail(statusCode: number, code: string, message: string): never {
    const err = new Error(message) as Error & { statusCode: number; code: string };
    err.statusCode = statusCode;
    err.code = code;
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

export const attendanceService = new AttendanceService();