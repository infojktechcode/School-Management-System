import { Prisma, AuditAction } from '@prisma/client';
import type { CreateTimetableDto, UpdateTimetableDto, TimetableQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class TimetableService {
  async findAll(schoolId: string, query: TimetableQueryDto) {
    const { page = 1, limit = 20, search, academicYearId, termId, classLevelId, streamId } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.TimetableWhereInput = {
      schoolId,
      deletedAt: null,
      ...(academicYearId && { academicYearId }),
      ...(termId && { termId }),
      ...(classLevelId && { classLevelId }),
      ...(streamId && { streamId }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [timetables, total] = await Promise.all([
      prisma.timetable.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.timetable.count({ where }),
    ]);

    return {
      data: timetables,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const timetable = await prisma.timetable.findFirst({
      where: { id, schoolId, deletedAt: null },
    });

    if (!timetable) return null;
    return timetable;
  }

  async create(schoolId: string, data: CreateTimetableDto, actorId: string, ip?: string) {
    const name = data.name?.trim() ?? null;
    const academicYearId = data.academicYearId;
    const termId = data.termId;
    const classLevelId = data.classLevelId ?? null;
    const streamId = data.streamId ?? null;

    // Validate academicYear exists and belongs to school
    const academicYear = await prisma.academicYear.findFirst({
      where: { id: academicYearId, schoolId, deletedAt: null },
    });
    if (!academicYear) {
      const err = new Error('Academic year not found in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 404;
      err.code = 'ACADEMIC_YEAR_NOT_FOUND';
      throw err;
    }

    // Validate term exists, belongs to school, and belongs to the academicYear
    const term = await prisma.term.findFirst({
      where: { id: termId, academicYearId, deletedAt: null },
    });
    if (!term) {
      const err = new Error('Term not found in this academic year') as Error & { statusCode?: number; code?: string };
      err.statusCode = 404;
      err.code = 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR';
      throw err;
    }

    // Validate classLevel if provided
    if (classLevelId) {
      const classLevel = await prisma.classLevel.findFirst({
        where: { id: classLevelId, schoolId, deletedAt: null },
      });
      if (!classLevel) {
        const err = new Error('Class level not found in this school') as Error & { statusCode?: number; code?: string };
        err.statusCode = 404;
        err.code = 'CLASS_LEVEL_NOT_FOUND';
        throw err;
      }
    }

    // Validate stream if provided
    if (streamId) {
      if (!classLevelId) {
        const err = new Error('classLevelId is required when streamId is provided') as Error & { statusCode?: number; code?: string };
        err.statusCode = 400;
        err.code = 'CLASS_LEVEL_REQUIRED_FOR_STREAM';
        throw err;
      }
      const stream = await prisma.stream.findFirst({
        where: { id: streamId, classLevelId, deletedAt: null },
      });
      if (!stream) {
        const err = new Error('Stream not found in this class level') as Error & { statusCode?: number; code?: string };
        err.statusCode = 404;
        err.code = 'STREAM_NOT_FOUND_IN_CLASS_LEVEL';
        throw err;
      }
    }

    // Check for duplicate name within the same term/academicYear/classLevel/stream
    const existing = await prisma.timetable.findFirst({
      where: {
        schoolId,
        termId,
        academicYearId,
        classLevelId,
        streamId,
        name,
      },
    });
    if (existing) {
      const err = new Error('Timetable name already exists for this term/class level/stream combination') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'TIMETABLE_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      const timetable = await tx.timetable.create({
        data: {
          schoolId,
          academicYearId,
          termId,
          classLevelId,
          streamId,
          name,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Timetable',
        entityId: timetable.id,
        after: timetable,
        ipAddress: ip,
      });

      return timetable;
    });
  }

  async update(schoolId: string, id: string, data: UpdateTimetableDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.timetable.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.TimetableUpdateInput = { ...data };
      if (data.name !== undefined) {
        updateData.name = data.name?.trim() ?? null;
        // Check for duplicate on update
        const dup = await tx.timetable.findFirst({
          where: {
            schoolId,
            termId: data.termId ?? before.termId,
            academicYearId: data.academicYearId ?? before.academicYearId,
            classLevelId: data.classLevelId ?? before.classLevelId,
            streamId: data.streamId ?? before.streamId,
            name: updateData.name as string,
            NOT: { id },
          },
        });
        if (dup) {
          const err = new Error('Timetable name already exists for this term/class level/stream combination') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'TIMETABLE_DUPLICATE';
          throw err;
        }
      }

      // Validate academicYearId if provided
      let targetAcademicYearId = before.academicYearId;
      if (data.academicYearId && data.academicYearId !== before.academicYearId) {
        const academicYear = await tx.academicYear.findFirst({
          where: { id: data.academicYearId, schoolId, deletedAt: null },
        });
        if (!academicYear) {
          const err = new Error('Academic year not found in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 404;
          err.code = 'ACADEMIC_YEAR_NOT_FOUND';
          throw err;
        }
        targetAcademicYearId = data.academicYearId;
        updateData.academicYear = { connect: { id: data.academicYearId } };
      }

      // Validate termId if provided
      let targetTermId = before.termId;
      if (data.termId && data.termId !== before.termId) {
        const term = await tx.term.findFirst({
          where: { id: data.termId, academicYearId: targetAcademicYearId, deletedAt: null },
        });
        if (!term) {
          const err = new Error('Term not found in this academic year') as Error & { statusCode?: number; code?: string };
          err.statusCode = 404;
          err.code = 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR';
          throw err;
        }
        targetTermId = data.termId;
        updateData.term = { connect: { id: data.termId } };
      }

      // Validate classLevelId if provided
      let targetClassLevelId = before.classLevelId;
      if (data.classLevelId !== undefined) {
        if (data.classLevelId) {
          const classLevel = await tx.classLevel.findFirst({
            where: { id: data.classLevelId, schoolId, deletedAt: null },
          });
          if (!classLevel) {
            const err = new Error('Class level not found in this school') as Error & { statusCode?: number; code?: string };
            err.statusCode = 404;
            err.code = 'CLASS_LEVEL_NOT_FOUND';
            throw err;
          }
          targetClassLevelId = data.classLevelId;
          updateData.classLevel = { connect: { id: data.classLevelId } };
        } else {
          updateData.classLevel = { disconnect: true };
          targetClassLevelId = null;
        }
      }

      // Validate streamId if provided
      let targetStreamId = before.streamId;
      if (data.streamId !== undefined) {
        if (data.streamId) {
          if (!targetClassLevelId) {
            const err = new Error('classLevelId is required when streamId is provided') as Error & { statusCode?: number; code?: string };
            err.statusCode = 400;
            err.code = 'CLASS_LEVEL_REQUIRED_FOR_STREAM';
            throw err;
          }
          const stream = await tx.stream.findFirst({
            where: { id: data.streamId, classLevelId: targetClassLevelId, deletedAt: null },
          });
          if (!stream) {
            const err = new Error('Stream not found in this class level') as Error & { statusCode?: number; code?: string };
            err.statusCode = 404;
            err.code = 'STREAM_NOT_FOUND_IN_CLASS_LEVEL';
            throw err;
          }
          targetStreamId = data.streamId;
          updateData.stream = { connect: { id: data.streamId } };
        } else {
          updateData.stream = { disconnect: true };
          targetStreamId = null;
        }
      }

      // If moving to new scope, check for duplicate name there
      if (
        (data.academicYearId && data.academicYearId !== before.academicYearId) ||
        (data.termId && data.termId !== before.termId) ||
        (data.classLevelId !== undefined && data.classLevelId !== before.classLevelId) ||
        (data.streamId !== undefined && data.streamId !== before.streamId)
      ) {
        const dup = await tx.timetable.findFirst({
          where: {
            schoolId,
            termId: targetTermId,
            academicYearId: targetAcademicYearId,
            classLevelId: targetClassLevelId,
            streamId: targetStreamId,
            name: updateData.name as string ?? before.name,
            NOT: { id },
          },
        });
        if (dup) {
          const err = new Error('Timetable name already exists for this term/class level/stream combination') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'TIMETABLE_DUPLICATE';
          throw err;
        }
      }

      const timetable = await tx.timetable.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Timetable',
        entityId: id,
        before,
        after: timetable,
        ipAddress: ip,
      });

      return timetable;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.timetable.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;

      await tx.timetable.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Timetable',
        entityId: id,
        before,
        ipAddress: ip,
      });

      return true;
    });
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

export const timetableService = new TimetableService();