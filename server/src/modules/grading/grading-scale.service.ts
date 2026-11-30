import { Prisma, AuditAction } from '@prisma/client';
import type { CreateGradingScaleDto, UpdateGradingScaleDto, GradingScaleQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class GradingScaleService {
  async findAll(schoolId: string, query: GradingScaleQueryDto) {
    const { page = 1, limit = 20, gradingSystemId } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.GradingScaleWhereInput = {
      deletedAt: null,
      ...(gradingSystemId && { gradingSystemId }),
      gradingSystem: { schoolId, deletedAt: null },
    };
    const [data, total] = await Promise.all([
      prisma.gradingScale.findMany({ where, skip, take: limit, orderBy: { minMarks: 'desc' } }),
      prisma.gradingScale.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.gradingScale.findFirst({
      where: { id, deletedAt: null, gradingSystem: { schoolId, deletedAt: null } },
    });
  }

  async create(schoolId: string, data: CreateGradingScaleDto, actorId: string, ip?: string) {
    await this.validateSystem(schoolId, data.gradingSystemId);
    this.validateRange(data.minMarks, data.maxMarks);

    return await prisma.$transaction(async (tx) => {
      await this.checkOverlap(tx, data.gradingSystemId, data.minMarks, data.maxMarks);

      const existing = await tx.gradingScale.findFirst({
        where: { gradingSystemId: data.gradingSystemId, gradeName: data.gradeName, deletedAt: null },
      });
      if (existing) this.fail(409, 'GRADING_SCALE_DUPLICATE', 'Grade name already exists in this grading system');

      const scale = await tx.gradingScale.create({
        data: {
          gradingSystemId: data.gradingSystemId,
          gradeName: data.gradeName,
          minMarks: data.minMarks,
          maxMarks: data.maxMarks,
          points: data.points,
          remarks: data.remarks?.trim() || null,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'GradingScale',
        entityId: scale.id,
        after: scale,
        ipAddress: ip,
      });
      return scale;
    });
  }

  async update(schoolId: string, id: string, data: UpdateGradingScaleDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.gradingScale.findFirst({
        where: { id, deletedAt: null, gradingSystem: { schoolId, deletedAt: null } },
      });
      if (!before) return null;

      if (data.gradeName !== undefined) {
        const dup = await tx.gradingScale.findFirst({
          where: {
            gradingSystemId: before.gradingSystemId,
            gradeName: data.gradeName,
            deletedAt: null,
            NOT: { id },
          },
        });
        if (dup) this.fail(409, 'GRADING_SCALE_DUPLICATE', 'Grade name already exists in this grading system');
      }

      const minMarks = data.minMarks ?? Number(before.minMarks);
      const maxMarks = data.maxMarks ?? Number(before.maxMarks);
      this.validateRange(minMarks, maxMarks);
      await this.checkOverlap(tx, before.gradingSystemId, minMarks, maxMarks, id);

      const updateData: Prisma.GradingScaleUpdateInput = {};
      if (data.gradeName !== undefined) updateData.gradeName = data.gradeName;
      if (data.minMarks !== undefined) updateData.minMarks = data.minMarks;
      if (data.maxMarks !== undefined) updateData.maxMarks = data.maxMarks;
      if (data.points !== undefined) updateData.points = data.points;
      if (data.remarks !== undefined) updateData.remarks = data.remarks?.trim() || null;

      const scale = await tx.gradingScale.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'GradingScale',
        entityId: id,
        before,
        after: scale,
        ipAddress: ip,
      });
      return scale;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.gradingScale.findFirst({
        where: { id, deletedAt: null, gradingSystem: { schoolId, deletedAt: null } },
      });
      if (!before) return false;
      await tx.gradingScale.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'GradingScale',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  private async validateSystem(schoolId: string, id: string) {
    const system = await prisma.gradingSystem.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!system) this.fail(404, 'GRADING_SYSTEM_NOT_FOUND', 'Grading system not found in this school');
  }

  private validateRange(min: number, max: number) {
    if (min > max) this.fail(400, 'INVALID_GRADE_RANGE', 'Minimum marks cannot exceed maximum marks');
  }

  private async checkOverlap(tx: any, systemId: string, min: number, max: number, excludeId?: string) {
    const overlapping = await tx.gradingScale.findFirst({
      where: {
        gradingSystemId: systemId,
        deletedAt: null,
        AND: [{ minMarks: { lte: max } }, { maxMarks: { gte: min } }],
        ...(excludeId && { NOT: { id: excludeId } }),
      },
    });
    if (overlapping) this.fail(409, 'GRADING_SCALE_OVERLAP', 'Grade range overlaps an existing scale in this system');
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

export const gradingScaleService = new GradingScaleService();