import { Prisma, AuditAction } from '@prisma/client';
import type { CreateTimetableEntryDto, UpdateTimetableEntryDto, TimetableEntryQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class TimetableEntryService {
  async findAll(schoolId: string, query: TimetableEntryQueryDto) {
    const { page = 1, limit = 20, timetableId, dayOfWeek, subjectId, teacherId } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.TimetableEntryWhereInput = {
      timetable: { schoolId, deletedAt: null },
      deletedAt: null,
      ...(timetableId && { timetableId }),
      ...(typeof dayOfWeek === 'number' && { dayOfWeek }),
      ...(subjectId && { subjectId }),
      ...(teacherId && { teacherId }),
    };

    const [entries, total] = await Promise.all([
      prisma.timetableEntry.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ dayOfWeek: 'asc' }, { period: 'asc' }],
        include: {
          timetable: {
            include: {
              academicYear: true,
              term: true,
              classLevel: true,
              stream: true,
            },
          },
          subject: true,
          teacher: { include: { user: true } },
        },
      }),
      prisma.timetableEntry.count({ where }),
    ]);

    return {
      data: entries,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const entry = await prisma.timetableEntry.findFirst({
      where: { id, timetable: { schoolId, deletedAt: null }, deletedAt: null },
      include: {
        timetable: {
          include: {
            academicYear: true,
            term: true,
            classLevel: true,
            stream: true,
          },
        },
        subject: true,
        teacher: { include: { user: true } },
      },
    });

    if (!entry) return null;
    return entry;
  }

  async create(schoolId: string, data: CreateTimetableEntryDto, actorId: string, ip?: string) {
    const timetableId = data.timetableId;
    const dayOfWeek = data.dayOfWeek;
    const period = data.period;
    const startTime = data.startTime;
    const endTime = data.endTime;
    const subjectId = data.subjectId;
    const teacherId = data.teacherId ?? null;
    const room = data.room?.trim() ?? null;

    // Validate timetable exists and belongs to school
    const timetable = await prisma.timetable.findFirst({
      where: { id: timetableId, schoolId, deletedAt: null },
      include: { term: true },
    });
    if (!timetable) {
      const err = new Error('Timetable not found in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 404;
      err.code = 'TIMETABLE_NOT_FOUND';
      throw err;
    }

    // Validate subject exists and belongs to school
    const subject = await prisma.subject.findFirst({
      where: { id: subjectId, schoolId },
    });
    if (!subject) {
      const err = new Error('Subject not found in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 404;
      err.code = 'SUBJECT_NOT_FOUND';
      throw err;
    }

    // Validate teacher if provided
    if (teacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: { id: teacherId, schoolId, isActive: true },
      });
      if (!teacher) {
        const err = new Error('Teacher not found in this school or inactive') as Error & { statusCode?: number; code?: string };
        err.statusCode = 404;
        err.code = 'TEACHER_NOT_FOUND';
        throw err;
      }
    }

    // Validate time range
    if (startTime >= endTime) {
      const err = new Error('startTime must be before endTime') as Error & { statusCode?: number; code?: string };
      err.statusCode = 400;
      err.code = 'INVALID_TIME_RANGE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      // Conflict detection: Teacher, Room, Stream
      await this.checkConflicts(tx, schoolId, timetable.termId, dayOfWeek, period, {
        teacherId,
        room,
        streamId: timetable.streamId,
        excludeEntryId: null,
      });

      const entry = await tx.timetableEntry.create({
        data: {
          timetableId,
          dayOfWeek,
          period,
          startTime,
          endTime,
          subjectId,
          teacherId,
          room,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'TimetableEntry',
        entityId: entry.id,
        after: entry,
        ipAddress: ip,
      });

      return entry;
    });
  }

  async update(schoolId: string, id: string, data: UpdateTimetableEntryDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.timetableEntry.findFirst({
        where: { id, timetable: { schoolId, deletedAt: null }, deletedAt: null },
        include: { timetable: { include: { term: true } } },
      });
      if (!before) return null;

      const timetable = before.timetable;
      const dayOfWeek = data.dayOfWeek ?? before.dayOfWeek;
      const period = data.period ?? before.period;
      const startTime = data.startTime ?? before.startTime;
      const endTime = data.endTime ?? before.endTime;
      const subjectId = data.subjectId ?? before.subjectId;
      const teacherId = data.teacherId !== undefined ? data.teacherId : before.teacherId;
      const room = data.room !== undefined ? (data.room?.trim() ?? null) : before.room;

      // Validate subject if changed
      if (data.subjectId && data.subjectId !== before.subjectId) {
        const subject = await tx.subject.findFirst({
          where: { id: data.subjectId, schoolId },
        });
        if (!subject) {
          const err = new Error('Subject not found in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 404;
          err.code = 'SUBJECT_NOT_FOUND';
          throw err;
        }
      }

      // Validate teacher if changed
      if (data.teacherId !== undefined && data.teacherId !== before.teacherId) {
        if (data.teacherId) {
          const teacher = await tx.teacher.findFirst({
            where: { id: data.teacherId, schoolId, isActive: true },
          });
          if (!teacher) {
            const err = new Error('Teacher not found in this school or inactive') as Error & { statusCode?: number; code?: string };
            err.statusCode = 404;
            err.code = 'TEACHER_NOT_FOUND';
            throw err;
          }
        }
      }

      // Validate time range
      if (startTime >= endTime) {
        const err = new Error('startTime must be before endTime') as Error & { statusCode?: number; code?: string };
        err.statusCode = 400;
        err.code = 'INVALID_TIME_RANGE';
        throw err;
      }

      // Conflict detection (exclude current entry)
      await this.checkConflicts(tx, schoolId, timetable.termId, dayOfWeek, period, {
        teacherId,
        room,
        streamId: timetable.streamId,
        excludeEntryId: id,
      });

      const updateData: Prisma.TimetableEntryUpdateInput = {};
      if (data.dayOfWeek !== undefined) updateData.dayOfWeek = data.dayOfWeek;
      if (data.period !== undefined) updateData.period = data.period;
      if (data.startTime !== undefined) updateData.startTime = data.startTime;
      if (data.endTime !== undefined) updateData.endTime = data.endTime;
      if (data.subjectId !== undefined) updateData.subject = { connect: { id: data.subjectId } };
      if (data.teacherId !== undefined) {
        if (data.teacherId) {
          updateData.teacher = { connect: { id: data.teacherId } };
        } else {
          updateData.teacher = { disconnect: true };
        }
      }
      if (data.room !== undefined) updateData.room = data.room?.trim() ?? null;

      const entry = await tx.timetableEntry.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'TimetableEntry',
        entityId: id,
        before,
        after: entry,
        ipAddress: ip,
      });

      return entry;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.timetableEntry.findFirst({
        where: { id, timetable: { schoolId, deletedAt: null }, deletedAt: null },
      });
      if (!before) return false;

      await tx.timetableEntry.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'TimetableEntry',
        entityId: id,
        before,
        ipAddress: ip,
      });

      return true;
    });
  }

  private async checkConflicts(
    tx: any,
    schoolId: string,
    termId: string,
    dayOfWeek: number,
    period: number,
    options: {
      teacherId: string | null;
      room: string | null;
      streamId: string | null;
      excludeEntryId: string | null;
    }
  ) {
    const { teacherId, room, streamId, excludeEntryId } = options;

    // Teacher conflict: same teacher, same dayOfWeek, same period, same term
    if (teacherId) {
      const teacherConflict = await tx.timetableEntry.findFirst({
        where: {
          teacherId,
          dayOfWeek,
          period,
          timetable: { schoolId, termId, deletedAt: null },
          deletedAt: null,
          ...(excludeEntryId && { NOT: { id: excludeEntryId } }),
        },
        include: { timetable: true },
      });
      if (teacherConflict) {
        const err = new Error('Teacher already has a class at this time') as Error & { statusCode?: number; code?: string };
        err.statusCode = 409;
        err.code = 'TEACHER_CONFLICT';
        throw err;
      }
    }

    // Room conflict: same room, same dayOfWeek, same period, same term
    if (room) {
      const roomConflict = await tx.timetableEntry.findFirst({
        where: {
          room,
          dayOfWeek,
          period,
          timetable: { schoolId, termId, deletedAt: null },
          deletedAt: null,
          ...(excludeEntryId && { NOT: { id: excludeEntryId } }),
        },
        include: { timetable: true },
      });
      if (roomConflict) {
        const err = new Error('Room already booked at this time') as Error & { statusCode?: number; code?: string };
        err.statusCode = 409;
        err.code = 'ROOM_CONFLICT';
        throw err;
      }
    }

    // Stream conflict: same stream, same dayOfWeek, same period, same term
    if (streamId) {
      const streamConflict = await tx.timetableEntry.findFirst({
        where: {
          dayOfWeek,
          period,
          timetable: { schoolId, termId, streamId, deletedAt: null },
          deletedAt: null,
          ...(excludeEntryId && { NOT: { id: excludeEntryId } }),
        },
        include: { timetable: true },
      });
      if (streamConflict) {
        const err = new Error('Stream already has a class at this time') as Error & { statusCode?: number; code?: string };
        err.statusCode = 409;
        err.code = 'STREAM_CONFLICT';
        throw err;
      }
    }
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
    }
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

export const timetableEntryService = new TimetableEntryService();