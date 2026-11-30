import { Prisma, AuditAction } from '@prisma/client';
import type { CreateFeeCategoryDto, UpdateFeeCategoryDto, FeeCategoryQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class FeeCategoryService {
  async findAll(schoolId: string, query: FeeCategoryQueryDto) {
    const { page = 1, limit = 20, search, isMandatory } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.FeeCategoryWhereInput = {
      schoolId,
      deletedAt: null,
      ...(typeof isMandatory === 'boolean' && { isMandatory }),
      ...(search && { name: { contains: search.trim(), mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      prisma.feeCategory.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      prisma.feeCategory.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.feeCategory.findFirst({ where: { id, schoolId, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateFeeCategoryDto, actorId: string, ip?: string) {
    const name = data.name.trim();
    const existing = await prisma.feeCategory.findFirst({ where: { schoolId, name, deletedAt: null } });
    if (existing) this.fail(409, 'FEE_CATEGORY_DUPLICATE', 'Fee category name already exists in this school');

    try {
      return await prisma.$transaction(async (tx) => {
        const category = await tx.feeCategory.create({
          data: {
            schoolId,
            name,
            description: data.description?.trim() || null,
            isMandatory: data.isMandatory ?? true,
          },
        });
        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: 'CREATE',
          entity: 'FeeCategory',
          entityId: category.id,
          after: category,
          ipAddress: ip,
        });
        return category;
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: string }).code === 'P2002'
      ) {
        this.fail(409, 'FEE_CATEGORY_DUPLICATE', 'Fee category name already exists in this school');
      }
      throw error;
    }
  }

  async update(schoolId: string, id: string, data: UpdateFeeCategoryDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.feeCategory.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.FeeCategoryUpdateInput = {};
      if (data.name !== undefined) {
        updateData.name = data.name.trim();
        const dup = await tx.feeCategory.findFirst({
          where: { schoolId, name: updateData.name as string, deletedAt: null, NOT: { id } },
        });
        if (dup) this.fail(409, 'FEE_CATEGORY_DUPLICATE', 'Fee category name already exists in this school');
      }
      if (data.description !== undefined) updateData.description = data.description?.trim() || null;
      if (data.isMandatory !== undefined) updateData.isMandatory = data.isMandatory;

      const category = await tx.feeCategory.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'FeeCategory',
        entityId: id,
        before,
        after: category,
        ipAddress: ip,
      });
      return category;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.feeCategory.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;
      await tx.feeCategory.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'FeeCategory',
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

export const feeCategoryService = new FeeCategoryService();
