import { Prisma, AuditAction } from '@prisma/client';
import { calculateGrade } from '@school-mgmt/shared';
import type { CreateMarkDto, BulkMarkDto, UpdateMarkDto, MarkQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class MarkService {
  async findAll(schoolId: string, query: MarkQueryDto) {
    const { page = 1, limit = 20, examinationId, subjectId, studentId } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.MarkWhereInput = {
      deletedAt: null,
      examination: { schoolId },
      ...(examinationId && { examinationId }),
      ...(subjectId && { subjectId }),
      ...(studentId && { studentId }),
    };
    const [data, total] = await Promise.all([
      prisma.mark.findMany({ where, skip, take: limit, orderBy: { studentId: 'asc' } }),
      prisma.mark.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.mark.findFirst({ where: { id, examination: { schoolId }, deletedAt: null } });
  }

  async create(schoolId: string, data: CreateMarkDto, actorId: string, ip?: string) {
    const exam = await this.validateExam(schoolId, data.examinationId);
    if (exam.isPublished) this.fail(409, 'EXAM_PUBLISHED', 'Cannot modify marks for a published examination');
    await this.validateStudent(schoolId, data.studentId);
    await this.validateSubject(schoolId, data.subjectId);
    this.validateMarks(data.marksObtained, data.maxMarks);

    const existing = await prisma.mark.findFirst({
      where: {
        examinationId: data.examinationId,
        studentId: data.studentId,
        subjectId: data.subjectId,
        deletedAt: null,
      },
    });
    if (existing) this.fail(409, 'MARK_DUPLICATE', 'Mark already recorded for this student and subject');

    const grade = this.computeGrade(data.marksObtained, data.maxMarks);
    return await prisma.$transaction(async (tx) => {
      const mark = await tx.mark.create({
        data: {
          examinationId: data.examinationId,
          studentId: data.studentId,
          subjectId: data.subjectId,
          marksObtained: data.marksObtained,
          maxMarks: data.maxMarks,
          grade: grade?.gradeName ?? null,
          points: grade?.points ?? null,
          remarks: data.remarks?.trim() || null,
          recordedBy: actorId,
        },
      });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Mark',
        entityId: mark.id,
        after: mark,
        ipAddress: ip,
      });
      return mark;
    });
  }

  async createBulk(schoolId: string, data: BulkMarkDto, actorId: string, ip?: string) {
    const exam = await this.validateExam(schoolId, data.examinationId);
    if (exam.isPublished) this.fail(409, 'EXAM_PUBLISHED', 'Cannot modify marks for a published examination');
    await this.validateSubject(schoolId, data.subjectId);

    const seen = new Set<string>();
    const inBatchDuplicates = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => {
        if (seen.has(e.studentId)) return true;
        seen.add(e.studentId);
        return false;
      })
      .map(({ index }) => index);
    if (inBatchDuplicates.length > 0) {
      this.fail(409, 'MARK_DUPLICATE', 'Duplicate student in mark batch', inBatchDuplicates.map(String));
    }

    for (const entry of data.entries) this.validateMarks(entry.marksObtained, data.maxMarks);

    const studentIds = data.entries.map((e) => e.studentId);
    const students = await prisma.student.findMany({
      where: { schoolId, deletedAt: null, id: { in: studentIds } },
    });
    const found = new Set(students.map((s) => s.id));
    const missing = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => !found.has(e.studentId))
      .map(({ index }) => index);
    if (missing.length > 0) this.fail(404, 'STUDENT_NOT_FOUND', 'One or more students not found', missing.map(String));

    const existing = await prisma.mark.findMany({
      where: {
        examinationId: data.examinationId,
        subjectId: data.subjectId,
        studentId: { in: studentIds },
        deletedAt: null,
      },
    });
    const existingIds = new Set(existing.map((m) => m.studentId));
    const duplicates = data.entries
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => existingIds.has(e.studentId))
      .map(({ index }) => index);
    if (duplicates.length > 0) {
      this.fail(409, 'MARK_DUPLICATE', 'Mark already recorded for one or more students', duplicates.map(String));
    }

    return await prisma.$transaction(async (tx) => {
      const results: Prisma.MarkGetPayload<object>[] = [];
      for (const entry of data.entries) {
        const grade = this.computeGrade(entry.marksObtained, data.maxMarks);
        const mark = await tx.mark.create({
          data: {
            examinationId: data.examinationId,
            studentId: entry.studentId,
            subjectId: data.subjectId,
            marksObtained: entry.marksObtained,
            maxMarks: data.maxMarks,
            grade: grade?.gradeName ?? null,
            points: grade?.points ?? null,
            remarks: entry.remarks?.trim() || null,
            recordedBy: actorId,
          },
        });
        results.push(mark);
        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: 'CREATE',
          entity: 'Mark',
          entityId: mark.id,
          after: mark,
          ipAddress: ip,
        });
      }
      return results;
    });
  }

  async update(schoolId: string, id: string, data: UpdateMarkDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.mark.findFirst({
        where: { id, examination: { schoolId }, deletedAt: null },
        include: { examination: true },
      });
      if (!before) return null;
      if (before.examination.isPublished) this.fail(409, 'EXAM_PUBLISHED', 'Cannot modify marks for a published examination');

      const marksObtained = data.marksObtained ?? Number(before.marksObtained);
      const maxMarks = data.maxMarks ?? Number(before.maxMarks);
      this.validateMarks(marksObtained, maxMarks);
      const grade = this.computeGrade(marksObtained, maxMarks);

      const updateData: Prisma.MarkUpdateInput = {};
      if (data.marksObtained !== undefined) {
        updateData.marksObtained = data.marksObtained;
        updateData.grade = grade?.gradeName ?? null;
        updateData.points = grade?.points ?? null;
      }
      if (data.maxMarks !== undefined) {
        updateData.maxMarks = data.maxMarks;
        if (data.marksObtained === undefined) {
          updateData.grade = grade?.gradeName ?? null;
          updateData.points = grade?.points ?? null;
        }
      }
      if (data.remarks !== undefined) updateData.remarks = data.remarks?.trim() || null;
      updateData.recordedBy = actorId;

      const mark = await tx.mark.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Mark',
        entityId: id,
        before,
        after: mark,
        ipAddress: ip,
      });
      return mark;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.mark.findFirst({
        where: { id, examination: { schoolId }, deletedAt: null },
        include: { examination: true },
      });
      if (!before) return false;
      if (before.examination.isPublished) this.fail(409, 'EXAM_PUBLISHED', 'Cannot modify marks for a published examination');
      await tx.mark.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Mark',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  private async validateExam(schoolId: string, id: string) {
    const exam = await prisma.examination.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!exam) this.fail(404, 'EXAMINATION_NOT_FOUND', 'Examination not found in this school');
    return exam;
  }

  private async validateStudent(schoolId: string, id: string) {
    const student = await prisma.student.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!student) this.fail(404, 'STUDENT_NOT_FOUND', 'Student not found in this school');
  }

  private async validateSubject(schoolId: string, id: string) {
    const subject = await prisma.subject.findFirst({ where: { id, schoolId } });
    if (!subject) this.fail(404, 'SUBJECT_NOT_FOUND', 'Subject not found in this school');
  }

  private validateMarks(marks: number, maxMarks: number) {
    if (marks < 0 || marks > maxMarks) {
      this.fail(400, 'INVALID_MARKS', 'Marks must be between zero and the maximum');
    }
  }

  private computeGrade(marks: number, maxMarks: number) {
    const percentage = maxMarks > 0 ? (marks / maxMarks) * 100 : 0;
    return calculateGrade(percentage);
  }

  private fail(statusCode: number, code: string, message: string, entries?: string[]): never {
    const err = new Error(message) as Error & {
      statusCode: number; code: string; details?: Record<string, string[]>;
    };
    err.statusCode = statusCode;
    err.code = code;
    if (entries) err.details = { entries };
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

export const markService = new MarkService();