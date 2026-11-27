import { Prisma, AuditAction } from '@prisma/client';
import type { CreateStreamDto, UpdateStreamDto, StreamQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class StreamService {
  async findAll(schoolId: string, query: StreamQueryDto) {
    const { page = 1, limit = 20, search, classLevelId, classTeacherId } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.StreamWhereInput = {
      classLevel: { schoolId },
      deletedAt: null,
      ...(classLevelId && { classLevelId }),
      ...(classTeacherId && { classTeacherId }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [streams, total] = await Promise.all([
      prisma.stream.findMany({
        where,
        skip,
        take: limit,
        orderBy: { code: 'asc' },
      }),
      prisma.stream.count({ where }),
    ]);

    return {
      data: streams,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const stream = await prisma.stream.findFirst({
      where: { id, classLevel: { schoolId }, deletedAt: null },
    });

    if (!stream) return null;
    return stream;
  }

  async create(schoolId: string, data: CreateStreamDto, actorId: string, ip?: string) {
    const name = data.name.trim();
    const code = data.code.trim();
    const classLevelId = data.classLevelId;
    const classTeacherId = data.classTeacherId ?? null;

    // Validate classLevel exists and belongs to school
    const classLevel = await prisma.classLevel.findFirst({
      where: { id: classLevelId, schoolId, deletedAt: null },
    });
    if (!classLevel) {
      const err = new Error('Class level not found in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 404;
      err.code = 'CLASS_LEVEL_NOT_FOUND';
      throw err;
    }

    // Validate classTeacherId if provided
    if (classTeacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: { id: classTeacherId, schoolId, isActive: true },
      });
      if (!teacher) {
        const err = new Error('Teacher not found in this school or inactive') as Error & { statusCode?: number; code?: string };
        err.statusCode = 404;
        err.code = 'TEACHER_NOT_FOUND';
        throw err;
      }
    }

    // Check for duplicate code within the class level
    const existing = await prisma.stream.findFirst({
      where: { classLevelId, code },
    });
    if (existing) {
      const err = new Error('Stream code already exists in this class level') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'STREAM_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      const stream = await tx.stream.create({
        data: {
          classLevelId,
          name,
          code,
          capacity: data.capacity ?? 40,
          classTeacherId,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Stream',
        entityId: stream.id,
        after: stream,
        ipAddress: ip,
      });

      return stream;
    });
  }

  async update(schoolId: string, id: string, data: UpdateStreamDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.stream.findFirst({ where: { id, classLevel: { schoolId }, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.StreamUpdateInput = { ...data };
      if (data.name) {
        updateData.name = data.name.trim();
      }
      if (data.code) {
        updateData.code = data.code.trim();
        // Check for duplicate on update
        const dup = await tx.stream.findFirst({
          where: { classLevelId: before.classLevelId, code: updateData.code as string, NOT: { id } },
        });
        if (dup) {
          const err = new Error('Stream code already exists in this class level') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'STREAM_DUPLICATE';
          throw err;
        }
      }

      let targetClassLevelId = before.classLevelId;

      // If classLevelId is being changed, validate it exists and belongs to school
      if (data.classLevelId && data.classLevelId !== before.classLevelId) {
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

        // If moving to new class level, check for duplicate code there
        const dup = await tx.stream.findFirst({
          where: { classLevelId: targetClassLevelId, code: updateData.code as string || before.code },
        });
        if (dup) {
          const err = new Error('Stream code already exists in this class level') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'STREAM_DUPLICATE';
          throw err;
        }
      }

      // If classTeacherId is being changed, validate it exists and belongs to school
      if (data.classTeacherId !== undefined) {
        if (data.classTeacherId) {
          const teacher = await tx.teacher.findFirst({
            where: { id: data.classTeacherId, schoolId, isActive: true },
          });
          if (!teacher) {
            const err = new Error('Teacher not found in this school or inactive') as Error & { statusCode?: number; code?: string };
            err.statusCode = 404;
            err.code = 'TEACHER_NOT_FOUND';
            throw err;
          }
          updateData.classTeacher = { connect: { id: data.classTeacherId } };
        } else {
          updateData.classTeacher = { disconnect: true };
        }
      }

      const stream = await tx.stream.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Stream',
        entityId: id,
        before,
        after: stream,
        ipAddress: ip,
      });

      return stream;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.stream.findFirst({ where: { id, classLevel: { schoolId }, deletedAt: null } });
      if (!before) return false;

      await tx.stream.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Stream',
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

export const streamService = new StreamService();