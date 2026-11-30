import { Prisma, AuditAction } from '@prisma/client';
import type { CreateClassLevelDto, UpdateClassLevelDto, ClassLevelQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class ClassLevelService {
  async findAll(schoolId: string, query: ClassLevelQueryDto) {
    const { page = 1, limit = 20, search, section } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.ClassLevelWhereInput = {
      schoolId,
      deletedAt: null,
      ...(section && { section }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [classLevels, total] = await Promise.all([
      prisma.classLevel.findMany({
        where,
        skip,
        take: limit,
        orderBy: { levelOrder: 'asc' },
      }),
      prisma.classLevel.count({ where }),
    ]);

    return {
      data: classLevels,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const classLevel = await prisma.classLevel.findFirst({
      where: { id, schoolId, deletedAt: null },
    });

    if (!classLevel) return null;
    return classLevel;
  }

  async create(schoolId: string, data: CreateClassLevelDto, actorId: string, ip?: string) {
    const name = data.name.trim();
    const code = data.code.trim();

    // Check for duplicate code within the school
    const existing = await prisma.classLevel.findFirst({
      where: { schoolId, code },
    });
    if (existing) {
      const err = new Error('Class level code already exists in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'CLASS_LEVEL_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      const classLevel = await tx.classLevel.create({
        data: {
          schoolId,
          name,
          code,
          levelOrder: data.levelOrder,
          section: data.section?.trim() || null,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'ClassLevel',
        entityId: classLevel.id,
        after: classLevel,
        ipAddress: ip,
      });

      return classLevel;
    });
  }

  async update(schoolId: string, id: string, data: UpdateClassLevelDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.classLevel.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.ClassLevelUpdateInput = { ...data };
      if (data.name) {
        updateData.name = data.name.trim();
      }
      if (data.code) {
        updateData.code = data.code.trim();
        // Check for duplicate on update
        const dup = await tx.classLevel.findFirst({
          where: { schoolId, code: updateData.code as string, NOT: { id } },
        });
        if (dup) {
          const err = new Error('Class level code already exists in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'CLASS_LEVEL_DUPLICATE';
          throw err;
        }
      }
      if (data.section !== undefined) {
        updateData.section = data.section?.trim() || null;
      }

      const classLevel = await tx.classLevel.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'ClassLevel',
        entityId: id,
        before,
        after: classLevel,
        ipAddress: ip,
      });

      return classLevel;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.classLevel.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;

      await tx.classLevel.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'ClassLevel',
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

export const classLevelService = new ClassLevelService();