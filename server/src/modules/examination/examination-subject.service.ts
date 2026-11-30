import { Prisma, AuditAction } from '@prisma/client';
import type {
  CreateExaminationSubjectDto,
  UpdateExaminationSubjectDto,
  ExaminationSubjectQueryDto,
} from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class ExaminationSubjectService {
  async findAll(schoolId: string, query: ExaminationSubjectQueryDto) {
    const { page = 1, limit = 20, examinationId, subjectId } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.ExaminationSubjectWhereInput = {
      deletedAt: null,
      ...(examinationId && { examinationId }),
      ...(subjectId && { subjectId }),
      ...(schoolId && { examination: { schoolId, deletedAt: null } }),
    };
    const [data, total] = await Promise.all([
      prisma.examinationSubject.findMany({ where, skip, take: limit, orderBy: { subjectId: 'asc' } }),
      prisma.examinationSubject.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.examinationSubject.findFirst({
      where: { id, examination: { schoolId, deletedAt: null }, deletedAt: null },
    });
  }

  async create(schoolId: string, data: CreateExaminationSubjectDto, actorId: string, ip?: string) {
    const exam = await prisma.examination.findFirst({ where: { id: data.examinationId, schoolId, deletedAt: null } });
    if (!exam) this.fail(404, 'EXAMINATION_NOT_FOUND', 'Examination not found in this school');

    const subject = await prisma.subject.findFirst({ where: { id: data.subjectId, schoolId } });
    if (!subject) this.fail(404, 'SUBJECT_NOT_FOUND', 'Subject not found in this school');

    if (data.passMarks > data.maxMarks) this.fail(400, 'INVALID_PASS_MARKS', 'Pass marks cannot exceed maximum marks');

    const dup = await prisma.examinationSubject.findFirst({
      where: { examinationId: data.examinationId, subjectId: data.subjectId, deletedAt: null },
    });
    if (dup) this.fail(409, 'EXAMINATION_SUBJECT_DUPLICATE', 'Subject already added to this examination');

    return await prisma.$transaction(async (tx) => {
      const record = await tx.examinationSubject.create({
        data: {
          examinationId: data.examinationId,
          subjectId: data.subjectId,
          maxMarks: data.maxMarks,
          passMarks: data.passMarks,
          examDate: data.examDate ? new Date(data.examDate) : null,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'ExaminationSubject',
        entityId: record.id,
        after: record,
        ipAddress: ip,
      });
      return record;
    });
  }

  async update(schoolId: string, id: string, data: UpdateExaminationSubjectDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.examinationSubject.findFirst({
        where: { id, examination: { schoolId, deletedAt: null }, deletedAt: null },
      });
      if (!before) return null;

      const maxMarks = data.maxMarks ?? before.maxMarks;
      const passMarks = data.passMarks ?? before.passMarks;
      if (passMarks > maxMarks) this.fail(400, 'INVALID_PASS_MARKS', 'Pass marks cannot exceed maximum marks');

      const updateData: Prisma.ExaminationSubjectUpdateInput = {};
      if (data.maxMarks !== undefined) updateData.maxMarks = data.maxMarks;
      if (data.passMarks !== undefined) updateData.passMarks = data.passMarks;
      if (data.examDate !== undefined) updateData.examDate = data.examDate ? new Date(data.examDate) : null;

      const record = await tx.examinationSubject.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'ExaminationSubject',
        entityId: id,
        before,
        after: record,
        ipAddress: ip,
      });
      return record;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.examinationSubject.findFirst({
        where: { id, examination: { schoolId, deletedAt: null }, deletedAt: null },
      });
      if (!before) return false;
      await tx.examinationSubject.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'ExaminationSubject',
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

export const examinationSubjectService = new ExaminationSubjectService();