import { Prisma, AuditAction } from '@prisma/client';
import type { CreateAcademicYearDto, UpdateAcademicYearDto, AcademicYearQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class AcademicYearService {
  async findAll(schoolId: string, query: AcademicYearQueryDto) {
    const { page = 1, limit = 20, search, isCurrent } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.AcademicYearWhereInput = {
      schoolId,
      deletedAt: null,
      ...(typeof isCurrent === 'boolean' && { isCurrent }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [academicYears, total] = await Promise.all([
      prisma.academicYear.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startDate: 'desc' },
      }),
      prisma.academicYear.count({ where }),
    ]);

    return {
      data: academicYears,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const academicYear = await prisma.academicYear.findFirst({
      where: { id, schoolId, deletedAt: null },
    });

    if (!academicYear) return null;
    return academicYear;
  }

  async create(schoolId: string, data: CreateAcademicYearDto, actorId: string, ip?: string) {
    const name = data.name.trim();

    // Check for duplicate name within the school
    const existing = await prisma.academicYear.findFirst({
      where: { schoolId, name },
    });
    if (existing) {
      const err = new Error('Academic year name already exists in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'ACADEMIC_YEAR_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      // If setting as current, unset any existing current academic year in the same school
      if (data.isCurrent) {
        await tx.academicYear.updateMany({
          where: { schoolId, isCurrent: true },
          data: { isCurrent: false },
        });
      }

      const academicYear = await tx.academicYear.create({
        data: {
          ...data,
          name,
          schoolId,
          startDate: new Date(data.startDate),
          endDate: new Date(data.endDate),
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'AcademicYear',
        entityId: academicYear.id,
        after: academicYear,
        ipAddress: ip,
      });

      return academicYear;
    });
  }

  async update(schoolId: string, id: string, data: UpdateAcademicYearDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.academicYear.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.AcademicYearUpdateInput = { ...data };
      if (data.name) {
        updateData.name = data.name.trim();
        // Check for duplicate on update
        const dup = await tx.academicYear.findFirst({
          where: { schoolId, name: updateData.name as string, NOT: { id } },
        });
        if (dup) {
          const err = new Error('Academic year name already exists in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'ACADEMIC_YEAR_DUPLICATE';
          throw err;
        }
      }
      if (data.startDate) updateData.startDate = new Date(data.startDate);
      if (data.endDate) updateData.endDate = new Date(data.endDate);

      // If isCurrent is being changed to true, unset others
      if (data.isCurrent === true && before.isCurrent === false) {
        await tx.academicYear.updateMany({
          where: { schoolId, isCurrent: true },
          data: { isCurrent: false },
        });
      }

      const academicYear = await tx.academicYear.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'AcademicYear',
        entityId: id,
        before,
        after: academicYear,
        ipAddress: ip,
      });

      return academicYear;
    });
  }

  async setCurrent(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.academicYear.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      // Unset all current academic years in the school
      await tx.academicYear.updateMany({
        where: { schoolId, isCurrent: true },
        data: { isCurrent: false },
      });

      // Set the specified academic year as current
      const academicYear = await tx.academicYear.update({
        where: { id },
        data: { isCurrent: true },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'AcademicYear',
        entityId: id,
        before,
        after: academicYear,
        ipAddress: ip,
      });

      return academicYear;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.academicYear.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;

      await tx.academicYear.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'AcademicYear',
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

export const academicYearService = new AcademicYearService();