import { Prisma, AuditAction } from '@prisma/client';
import type { CreateExaminationDto, UpdateExaminationDto, ExaminationQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

type DbClient = Pick<typeof prisma, 'academicYear' | 'term'>;

export class ExaminationService {
  async findAll(schoolId: string, query: ExaminationQueryDto) {
    const { page = 1, limit = 20, search, academicYearId, termId, examType, isPublished } = query;
    const skip = (page - 1) * limit;
    const name = search?.trim();
    const where: Prisma.ExaminationWhereInput = {
      schoolId,
      deletedAt: null,
      ...(academicYearId && { academicYearId }),
      ...(termId && { termId }),
      ...(examType && { examType }),
      ...(typeof isPublished === 'boolean' && { isPublished }),
      ...(name && { name: { contains: name, mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      prisma.examination.findMany({ where, skip, take: limit, orderBy: { startDate: 'desc' } }),
      prisma.examination.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.examination.findFirst({ where: { id, schoolId, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateExaminationDto, actorId: string, ip?: string) {
    const name = data.name.trim();
    await this.validateAcademicYear(schoolId, data.academicYearId);
    await this.validateTerm(schoolId, data.termId, data.academicYearId);

    const existing = await prisma.examination.findFirst({
      where: { schoolId, termId: data.termId, name, deletedAt: null },
    });
    if (existing) this.fail(409, 'EXAMINATION_DUPLICATE', 'Examination name already exists in this term');

    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    if (startDate > endDate) this.fail(400, 'INVALID_DATE_RANGE', 'End date must not precede start date');

    return await prisma.$transaction(async (tx) => {
      const exam = await tx.examination.create({
        data: {
          schoolId,
          name,
          examType: data.examType,
          academicYearId: data.academicYearId,
          termId: data.termId,
          startDate,
          endDate,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Examination',
        entityId: exam.id,
        after: exam,
        ipAddress: ip,
      });
      return exam;
    });
  }

  async update(schoolId: string, id: string, data: UpdateExaminationDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.examination.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.ExaminationUpdateInput = {};
      if (data.name !== undefined) {
        updateData.name = data.name.trim();
        const dup = await tx.examination.findFirst({
          where: {
            schoolId,
            termId: data.termId ?? before.termId,
            name: updateData.name as string,
            deletedAt: null,
            NOT: { id },
          },
        });
        if (dup) this.fail(409, 'EXAMINATION_DUPLICATE', 'Examination name already exists in this term');
      }
      if (data.examType !== undefined) updateData.examType = data.examType;
      if (data.isPublished !== undefined) updateData.isPublished = data.isPublished;

      const targetYear = data.academicYearId ?? before.academicYearId;
      const targetTerm = data.termId ?? before.termId;
      if (data.academicYearId !== undefined && data.academicYearId !== before.academicYearId) {
        await this.validateAcademicYear(schoolId, data.academicYearId, tx);
        updateData.academicYear = { connect: { id: data.academicYearId } };
      }
      if (data.termId !== undefined && data.termId !== before.termId) {
        await this.validateTerm(schoolId, data.termId, targetYear, tx);
        updateData.term = { connect: { id: data.termId } };
      }
      if (data.academicYearId !== undefined && data.termId === undefined) {
        await this.validateTerm(schoolId, before.termId, targetYear, tx);
      }

      const startDate = data.startDate !== undefined ? new Date(data.startDate) : before.startDate;
      const endDate = data.endDate !== undefined ? new Date(data.endDate) : before.endDate;
      if (startDate > endDate) this.fail(400, 'INVALID_DATE_RANGE', 'End date must not precede start date');
      if (data.startDate !== undefined) updateData.startDate = startDate;
      if (data.endDate !== undefined) updateData.endDate = endDate;

      const exam = await tx.examination.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Examination',
        entityId: id,
        before,
        after: exam,
        ipAddress: ip,
      });
      return exam;
    });
  }

  async setPublished(schoolId: string, id: string, isPublished: boolean, actorId: string, ip?: string) {
    return await this.update(schoolId, id, { isPublished }, actorId, ip);
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.examination.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;
      await tx.examination.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Examination',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  private async validateAcademicYear(schoolId: string, id: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const year = await client.academicYear.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!year) this.fail(404, 'ACADEMIC_YEAR_NOT_FOUND', 'Academic year not found in this school');
  }

  private async validateTerm(schoolId: string, id: string, academicYearId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const term = await client.term.findFirst({ where: { id, academicYearId, deletedAt: null } });
    if (!term) this.fail(404, 'TERM_NOT_FOUND_IN_ACADEMIC_YEAR', 'Term not found in this academic year');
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

export const examinationService = new ExaminationService();