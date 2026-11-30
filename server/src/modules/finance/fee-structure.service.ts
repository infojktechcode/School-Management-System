import { Prisma, AuditAction } from '@prisma/client';
import type { CreateFeeStructureDto, UpdateFeeStructureDto, FeeStructureQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class FeeStructureService {
  async findAll(schoolId: string, query: FeeStructureQueryDto) {
    const { page = 1, limit = 20, academicYearId, termId, classLevelId, feeCategoryId } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.FeeStructureWhereInput = {
      schoolId,
      deletedAt: null,
      ...(academicYearId && { academicYearId }),
      ...(termId && { termId }),
      ...(classLevelId && { classLevelId }),
      ...(feeCategoryId && { feeCategoryId }),
    };
    const [data, total] = await Promise.all([
      prisma.feeStructure.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { feeCategory: { select: { id: true, name: true, isMandatory: true } } },
      }),
      prisma.feeStructure.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.feeStructure.findFirst({ where: { id, schoolId, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateFeeStructureDto, actorId: string, ip?: string) {
    await this.validateReferences(schoolId, data);

    return await prisma.$transaction(async (tx) => {
      const structure = await tx.feeStructure.create({
        data: {
          schoolId,
          feeCategoryId: data.feeCategoryId,
          academicYearId: data.academicYearId,
          termId: data.termId ?? null,
          classLevelId: data.classLevelId ?? null,
          amount: data.amount,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'FeeStructure',
        entityId: structure.id,
        after: structure,
        ipAddress: ip,
      });
      return structure;
    });
  }

  async update(schoolId: string, id: string, data: UpdateFeeStructureDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.feeStructure.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      // Re-validate any reference being changed against this school.
      const next = {
        feeCategoryId: data.feeCategoryId ?? before.feeCategoryId,
        academicYearId: data.academicYearId ?? before.academicYearId,
        termId: data.termId === undefined ? before.termId : data.termId,
        classLevelId: data.classLevelId === undefined ? before.classLevelId : data.classLevelId,
      };
      await this.validateReferences(schoolId, next);

      const updateData: Prisma.FeeStructureUpdateInput = {
        ...(data.feeCategoryId !== undefined && { feeCategoryId: data.feeCategoryId }),
        ...(data.academicYearId !== undefined && { academicYearId: data.academicYearId }),
        ...(data.termId !== undefined && { termId: data.termId ?? null }),
        ...(data.classLevelId !== undefined && { classLevelId: data.classLevelId ?? null }),
        ...(data.amount !== undefined && { amount: data.amount }),
      };

      const structure = await tx.feeStructure.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'FeeStructure',
        entityId: id,
        before,
        after: structure,
        ipAddress: ip,
      });
      return structure;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.feeStructure.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;
      await tx.feeStructure.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'FeeStructure',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  private async validateReferences(
    schoolId: string,
    data: { feeCategoryId: string; academicYearId: string; termId?: string | null; classLevelId?: string | null },
  ): Promise<void> {
    const feeCategory = await prisma.feeCategory.findFirst({
      where: { id: data.feeCategoryId, schoolId, deletedAt: null },
    });
    if (!feeCategory) this.fail(404, 'FEE_CATEGORY_NOT_FOUND', 'Fee category not found');

    const academicYear = await prisma.academicYear.findFirst({
      where: { id: data.academicYearId, schoolId, deletedAt: null },
    });
    if (!academicYear) this.fail(404, 'ACADEMIC_YEAR_NOT_FOUND', 'Academic year not found');

    if (data.termId) {
      // Term has no schoolId; it is tenant-scoped via academicYearId, which
      // was already validated for this school above.
      const term = await prisma.term.findFirst({
        where: { id: data.termId, academicYearId: data.academicYearId, deletedAt: null },
      });
      if (!term) this.fail(404, 'TERM_NOT_FOUND', 'Term not found in this academic year');
    }

    if (data.classLevelId) {
      const classLevel = await prisma.classLevel.findFirst({
        where: { id: data.classLevelId, schoolId, deletedAt: null },
      });
      if (!classLevel) this.fail(404, 'CLASS_LEVEL_NOT_FOUND', 'Class level not found');
    }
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

export const feeStructureService = new FeeStructureService();
