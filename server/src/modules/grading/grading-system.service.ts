import { Prisma, AuditAction } from '@prisma/client';
import type { CreateGradingSystemDto, UpdateGradingSystemDto, GradingSystemQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class GradingSystemService {
  async findAll(schoolId: string, query: GradingSystemQueryDto) {
    const { page = 1, limit = 20, search, isCbc } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.GradingSystemWhereInput = {
      schoolId,
      deletedAt: null,
      ...(typeof isCbc === 'boolean' && { isCbc }),
      ...(search && { name: { contains: search.trim(), mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      prisma.gradingSystem.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      prisma.gradingSystem.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.gradingSystem.findFirst({ where: { id, schoolId, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateGradingSystemDto, actorId: string, ip?: string) {
    const name = data.name.trim();
    const existing = await prisma.gradingSystem.findFirst({ where: { schoolId, name, deletedAt: null } });
    if (existing) this.fail(409, 'GRADING_SYSTEM_DUPLICATE', 'Grading system name already exists in this school');

    return await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.gradingSystem.updateMany({ where: { schoolId, isDefault: true, deletedAt: null }, data: { isDefault: false } });
      }
      const system = await tx.gradingSystem.create({
        data: { schoolId, name, isDefault: data.isDefault ?? false, isCbc: data.isCbc ?? false },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'GradingSystem',
        entityId: system.id,
        after: system,
        ipAddress: ip,
      });
      return system;
    });
  }

  async update(schoolId: string, id: string, data: UpdateGradingSystemDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.gradingSystem.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.GradingSystemUpdateInput = {};
      if (data.name !== undefined) {
        updateData.name = data.name.trim();
        const dup = await tx.gradingSystem.findFirst({
          where: { schoolId, name: updateData.name as string, deletedAt: null, NOT: { id } },
        });
        if (dup) this.fail(409, 'GRADING_SYSTEM_DUPLICATE', 'Grading system name already exists in this school');
      }
      if (data.isCbc !== undefined) updateData.isCbc = data.isCbc;
      if (data.isDefault === true) {
        await tx.gradingSystem.updateMany({ where: { schoolId, isDefault: true, deletedAt: null, NOT: { id } }, data: { isDefault: false } });
        updateData.isDefault = true;
      } else if (data.isDefault === false) {
        updateData.isDefault = false;
      }

      const system = await tx.gradingSystem.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'GradingSystem',
        entityId: id,
        before,
        after: system,
        ipAddress: ip,
      });
      return system;
    });
  }

  async setDefault(schoolId: string, id: string, actorId: string, ip?: string) {
    return await this.update(schoolId, id, { isDefault: true }, actorId, ip);
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.gradingSystem.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;
      await tx.gradingSystem.update({ where: { id }, data: { deletedAt: new Date(), isDefault: false } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'GradingSystem',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  private fail(statusCode: number, code: string, message: string): never {
    const err = new Error(message) as Error & { statusCode: number; code: string };
    err.statusCode = statusCode;
    err.code = code;
    throw err;
  }

  private async writeAuditLog(tx: any, log: {
    schoolId: string; userId: string; action: AuditAction; entity: string;
    entityId: string; before?: unknown; after?: unknown; ipAddress?: string;
  }) {
    await tx.auditLog.create({
      data: {
        ...log,
        before: log.before as Prisma.InputJsonValue | undefined,
        after: log.after as Prisma.InputJsonValue | undefined,
      },
    });
  }
}

export const gradingSystemService = new GradingSystemService();