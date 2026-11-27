import { Prisma, AuditAction } from '@prisma/client';
import type {
  CreateReportCardDto,
  UpdateReportCardDto,
  ReportCardQueryDto,
  GenerateReportCardsDto,
} from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class ReportCardService {
  async findAll(schoolId: string, query: ReportCardQueryDto) {
    const { page = 1, limit = 20, studentId, termId, classLevelId } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.ReportCardWhereInput = {
      schoolId,
      deletedAt: null,
      ...(studentId && { studentId }),
      ...(termId && { termId }),
      ...(classLevelId && { classLevelId }),
    };
    const [data, total] = await Promise.all([
      prisma.reportCard.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      prisma.reportCard.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.reportCard.findFirst({ where: { id, schoolId, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateReportCardDto, actorId: string, ip?: string) {
    await this.validateStudent(schoolId, data.studentId);
    await this.validateTerm(schoolId, data.termId);

    const existing = await prisma.reportCard.findFirst({
      where: { studentId: data.studentId, termId: data.termId, deletedAt: null },
    });
    if (existing) this.fail(409, 'REPORT_CARD_DUPLICATE', 'Report card already exists for this student and term');

    return await prisma.$transaction(async (tx) => {
      const card = await tx.reportCard.create({
        data: {
          schoolId,
          studentId: data.studentId,
          termId: data.termId,
          classLevelId: data.classLevelId ?? null,
          totalMarks: data.totalMarks ?? null,
          average: data.average ?? null,
          position: data.position ?? null,
          teacherRemarks: data.teacherRemarks?.trim() || null,
          principalRemarks: data.principalRemarks?.trim() || null,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'ReportCard',
        entityId: card.id,
        after: card,
        ipAddress: ip,
      });
      return card;
    });
  }

  async update(schoolId: string, id: string, data: UpdateReportCardDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.reportCard.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;
      if (before.publishedAt) this.fail(409, 'REPORT_CARD_PUBLISHED', 'Cannot modify a published report card');

      const updateData: Prisma.ReportCardUpdateInput = {};
      if (data.classLevelId !== undefined) {
        updateData.classLevel = data.classLevelId ? { connect: { id: data.classLevelId } } : { disconnect: true };
      }
      if (data.totalMarks !== undefined) updateData.totalMarks = data.totalMarks;
      if (data.average !== undefined) updateData.average = data.average;
      if (data.position !== undefined) updateData.position = data.position;
      if (data.teacherRemarks !== undefined) updateData.teacherRemarks = data.teacherRemarks?.trim() || null;
      if (data.principalRemarks !== undefined) updateData.principalRemarks = data.principalRemarks?.trim() || null;

      const card = await tx.reportCard.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'ReportCard',
        entityId: id,
        before,
        after: card,
        ipAddress: ip,
      });
      return card;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.reportCard.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;
      if (before.publishedAt) this.fail(409, 'REPORT_CARD_PUBLISHED', 'Cannot delete a published report card');
      await tx.reportCard.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'ReportCard',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  async generate(schoolId: string, data: GenerateReportCardsDto, actorId: string, ip?: string) {
    await this.validateTerm(schoolId, data.termId);

    // Optionally restrict to one class level.
    let studentIds: string[] | undefined;
    if (data.classLevelId) {
      const students = await prisma.student.findMany({
        where: { schoolId, deletedAt: null, classLevelId: data.classLevelId },
        select: { id: true },
      });
      studentIds = students.map((s) => s.id);
      if (studentIds.length === 0) return [];
    }

    const marks = await prisma.mark.findMany({
      where: {
        deletedAt: null,
        examination: { schoolId, termId: data.termId, deletedAt: null },
        ...(studentIds && { studentId: { in: studentIds } }),
      },
      select: { studentId: true, marksObtained: true, maxMarks: true },
    });

    const totals = new Map<string, { total: number; count: number }>();
    for (const mark of marks) {
      const entry = totals.get(mark.studentId) ?? { total: 0, count: 0 };
      entry.total += Number(mark.marksObtained);
      entry.count += 1;
      totals.set(mark.studentId, entry);
    }

    const rows = [...totals.entries()].map(([studentId, { total, count }]) => ({
      studentId,
      total,
      average: count > 0 ? total / count : 0,
    }));

    // Dense ranking: equal averages share the same position.
    const sortedAverages = [...new Set(rows.map((r) => r.average))].sort((a, b) => b - a);
    const rankByAverage = new Map(sortedAverages.map((avg, index) => [avg, index + 1]));

    return await prisma.$transaction(async (tx) => {
      const results: Prisma.ReportCardGetPayload<object>[] = [];
      for (const row of rows) {
        const existing = await tx.reportCard.findFirst({
          where: { studentId: row.studentId, termId: data.termId, deletedAt: null },
        });
        const payload = {
          totalMarks: row.total,
          average: row.average,
          position: rankByAverage.get(row.average) ?? null,
        };
        let card: Prisma.ReportCardGetPayload<object>;
        if (existing) {
          if (existing.publishedAt) continue; // never overwrite a published card
          card = await tx.reportCard.update({ where: { id: existing.id }, data: payload });
        } else {
          card = await tx.reportCard.create({
            data: {
              schoolId,
              studentId: row.studentId,
              termId: data.termId,
              classLevelId: data.classLevelId ?? null,
              ...payload,
            },
          });
        }
        results.push(card);
        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: existing ? 'UPDATE' : 'CREATE',
          entity: 'ReportCard',
          entityId: card.id,
          before: existing ?? undefined,
          after: card,
          ipAddress: ip,
        });
      }
      return results;
    });
  }

  async publish(schoolId: string, id: string, publishedAt: Date | undefined, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.reportCard.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;
      const card = await tx.reportCard.update({ where: { id }, data: { publishedAt: publishedAt ?? new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'ReportCard',
        entityId: id,
        before,
        after: card,
        ipAddress: ip,
      });
      return card;
    });
  }

  private async validateStudent(schoolId: string, id: string) {
    const student = await prisma.student.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!student) this.fail(404, 'STUDENT_NOT_FOUND', 'Student not found in this school');
  }

  private async validateTerm(schoolId: string, id: string) {
    const term = await prisma.term.findFirst({ where: { id, academicYear: { schoolId }, deletedAt: null } });
    if (!term) this.fail(404, 'TERM_NOT_FOUND', 'Term not found in this school');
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

export const reportCardService = new ReportCardService();