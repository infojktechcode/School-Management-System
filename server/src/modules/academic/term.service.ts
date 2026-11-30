import { Prisma, AuditAction } from '@prisma/client';
import type { CreateTermDto, UpdateTermDto, TermQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class TermService {
  async findAll(schoolId: string, query: TermQueryDto) {
    const { page = 1, limit = 20, search, academicYearId, isCurrent } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.TermWhereInput = {
      academicYear: { schoolId },
      deletedAt: null,
      ...(academicYearId && { academicYearId }),
      ...(typeof isCurrent === 'boolean' && { isCurrent }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [terms, total] = await Promise.all([
      prisma.term.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startDate: 'desc' },
      }),
      prisma.term.count({ where }),
    ]);

    return {
      data: terms,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const term = await prisma.term.findFirst({
      where: { id, academicYear: { schoolId }, deletedAt: null },
    });

    if (!term) return null;
    return term;
  }

  async create(schoolId: string, data: CreateTermDto, actorId: string, ip?: string) {
    const name = data.name.trim();
    const academicYearId = data.academicYearId;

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

    // Check for duplicate name within the academic year
    const existing = await prisma.term.findFirst({
      where: { academicYearId, name },
    });
    if (existing) {
      const err = new Error('Term name already exists in this academic year') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'TERM_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      // If setting as current, unset any existing current term in the same academic year
      if (data.isCurrent) {
        await tx.term.updateMany({
          where: { academicYearId, isCurrent: true },
          data: { isCurrent: false },
        });
      }

      const term = await tx.term.create({
        data: {
          name,
          startDate: new Date(data.startDate),
          endDate: new Date(data.endDate),
          academicYearId,
          isCurrent: data.isCurrent ?? false,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Term',
        entityId: term.id,
        after: term,
        ipAddress: ip,
      });

      return term;
    });
  }

  async update(schoolId: string, id: string, data: UpdateTermDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.term.findFirst({ where: { id, academicYear: { schoolId }, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.TermUpdateInput = { ...data };
      if (data.name) {
        updateData.name = data.name.trim();
        // Check for duplicate on update
        const dup = await tx.term.findFirst({
          where: { academicYearId: before.academicYearId, name: updateData.name as string, NOT: { id } },
        });
        if (dup) {
          const err = new Error('Term name already exists in this academic year') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'TERM_DUPLICATE';
          throw err;
        }
      }
      if (data.startDate) updateData.startDate = new Date(data.startDate);
      if (data.endDate) updateData.endDate = new Date(data.endDate);

      // If academicYearId is being changed, validate it exists and belongs to school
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

        // If moving to new academic year, check for duplicate name there
        const dup = await tx.term.findFirst({
          where: { academicYearId: targetAcademicYearId, name: updateData.name as string },
        });
        if (dup) {
          const err = new Error('Term name already exists in this academic year') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'TERM_DUPLICATE';
          throw err;
        }
      }

      // If isCurrent is being changed to true, unset others in the target academic year
      if (data.isCurrent === true && before.isCurrent === false) {
        await tx.term.updateMany({
          where: { academicYearId: targetAcademicYearId, isCurrent: true },
          data: { isCurrent: false },
        });
      }

      const term = await tx.term.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Term',
        entityId: id,
        before,
        after: term,
        ipAddress: ip,
      });

      return term;
    });
  }

  async setCurrent(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.term.findFirst({ where: { id, academicYear: { schoolId }, deletedAt: null } });
      if (!before) return null;

      // Unset all current terms in the same academic year
      await tx.term.updateMany({
        where: { academicYearId: before.academicYearId, isCurrent: true },
        data: { isCurrent: false },
      });

      // Set the specified term as current
      const term = await tx.term.update({
        where: { id },
        data: { isCurrent: true },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Term',
        entityId: id,
        before,
        after: term,
        ipAddress: ip,
      });

      return term;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.term.findFirst({ where: { id, academicYear: { schoolId }, deletedAt: null } });
      if (!before) return false;

      await tx.term.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Term',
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

export const termService = new TermService();