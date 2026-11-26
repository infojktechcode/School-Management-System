import { Prisma, EnrollmentStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import type {
  CreateEnrollmentDto,
  UpdateEnrollmentDto,
  EnrollmentQueryDto,
  PromoteStudentDto,
  TransferStudentDto,
} from '@school-mgmt/shared';

export class EnrollmentService {
  async findAll(schoolId: string, query: EnrollmentQueryDto) {
    const { page = 1, limit = 20, studentId, classLevelId, streamId, academicYearId, termId, status } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.StudentEnrollmentWhereInput = {
      schoolId,
      ...(studentId && { studentId }),
      ...(classLevelId && { classLevelId }),
      ...(streamId && { streamId }),
      ...(academicYearId && { academicYearId }),
      ...(termId && { termId }),
      ...(status && { status }),
    };

    const [enrollments, total] = await Promise.all([
      prisma.studentEnrollment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          classLevel: { select: { id: true, name: true, code: true } },
          stream: { select: { id: true, name: true, code: true } },
          academicYear: { select: { id: true, name: true } },
          term: { select: { id: true, name: true } },
        },
      }),
      prisma.studentEnrollment.count({ where }),
    ]);

    return {
      data: enrollments,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const enrollment = await prisma.studentEnrollment.findFirst({
      where: { id, schoolId },
      include: {
        student: true,
        classLevel: true,
        stream: true,
        academicYear: true,
        term: true,
      },
    });

    return enrollment;
  }

  async create(schoolId: string, data: CreateEnrollmentDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      // Verify student belongs to school
      const student = await tx.student.findFirst({
        where: { id: data.studentId, schoolId, deletedAt: null },
      });
      if (!student) {
        const err = new Error('Student not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Verify class level belongs to school
      const classLevel = await tx.classLevel.findFirst({
        where: { id: data.classLevelId, schoolId },
      });
      if (!classLevel) {
        const err = new Error('Class level not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Verify stream belongs to class level if provided
      if (data.streamId) {
        const stream = await tx.stream.findFirst({
          where: { id: data.streamId, classLevelId: data.classLevelId },
        });
        if (!stream) {
          const err = new Error('Stream not found for this class level') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // Verify academic year belongs to school
      const academicYear = await tx.academicYear.findFirst({
        where: { id: data.academicYearId, schoolId },
      });
      if (!academicYear) {
        const err = new Error('Academic year not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Verify term belongs to academic year if provided
      if (data.termId) {
        const term = await tx.term.findFirst({
          where: { id: data.termId, academicYearId: data.academicYearId },
        });
        if (!term) {
          const err = new Error('Term not found for this academic year') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // Check for duplicate enrollment (unique constraint on studentId + academicYearId)
      const existing = await tx.studentEnrollment.findUnique({
        where: {
          studentId_academicYearId: {
            studentId: data.studentId,
            academicYearId: data.academicYearId,
          },
        },
      });
      if (existing) {
        const err = new Error('Student already enrolled for this academic year') as Error & { statusCode?: number };
        err.statusCode = 409;
        throw err;
      }

      const enrollment = await tx.studentEnrollment.create({
        data: {
          ...data,
          schoolId,
        },
      });

      // Also update the student's current class/stream if this is the current academic year
      if (academicYear.isCurrent) {
        await tx.student.update({
          where: { id: data.studentId },
          data: {
            classLevelId: data.classLevelId,
            streamId: data.streamId ?? null,
          },
        });
      }

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'StudentEnrollment',
        entityId: enrollment.id,
        after: enrollment,
        ipAddress: ip,
      });

      return enrollment;
    });
  }

  async update(schoolId: string, id: string, data: UpdateEnrollmentDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.studentEnrollment.findUnique({ where: { id } });
      if (!before || before.schoolId !== schoolId) return null;

      // Verify stream belongs to class level if both are being changed
      if (data.streamId && data.classLevelId) {
        const stream = await tx.stream.findFirst({
          where: { id: data.streamId, classLevelId: data.classLevelId },
        });
        if (!stream) {
          const err = new Error('Stream not found for this class level') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      } else if (data.streamId && !data.classLevelId) {
        // Check stream belongs to existing class level
        const stream = await tx.stream.findFirst({
          where: { id: data.streamId, classLevelId: before.classLevelId },
        });
        if (!stream) {
          const err = new Error('Stream not found for this class level') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      const enrollment = await tx.studentEnrollment.update({
        where: { id },
        data,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'StudentEnrollment',
        entityId: id,
        before,
        after: enrollment,
        ipAddress: ip,
      });

      return enrollment;
    });
  }

  async promoteStudent(schoolId: string, data: PromoteStudentDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      // Verify student belongs to school
      const student = await tx.student.findFirst({
        where: { id: data.studentId, schoolId, deletedAt: null },
      });
      if (!student) {
        const err = new Error('Student not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Get current enrollment to mark as PROMOTED
      const currentEnrollment = await tx.studentEnrollment.findFirst({
        where: { studentId: data.studentId, academicYear: { isCurrent: true } },
        orderBy: { createdAt: 'desc' },
      });

      // Verify new class level belongs to school
      const newClassLevel = await tx.classLevel.findFirst({
        where: { id: data.newClassLevelId, schoolId },
      });
      if (!newClassLevel) {
        const err = new Error('New class level not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Verify new stream belongs to new class level if provided
      if (data.newStreamId) {
        const stream = await tx.stream.findFirst({
          where: { id: data.newStreamId, classLevelId: data.newClassLevelId },
        });
        if (!stream) {
          const err = new Error('Stream not found for this class level') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // Verify new academic year belongs to school
      const newAcademicYear = await tx.academicYear.findFirst({
        where: { id: data.newAcademicYearId, schoolId },
      });
      if (!newAcademicYear) {
        const err = new Error('Academic year not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Verify new term belongs to new academic year if provided
      if (data.newTermId) {
        const term = await tx.term.findFirst({
          where: { id: data.newTermId, academicYearId: data.newAcademicYearId },
        });
        if (!term) {
          const err = new Error('Term not found for this academic year') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // Check for duplicate enrollment in new academic year
      const existing = await tx.studentEnrollment.findUnique({
        where: {
          studentId_academicYearId: {
            studentId: data.studentId,
            academicYearId: data.newAcademicYearId,
          },
        },
      });
      if (existing) {
        const err = new Error('Student already enrolled for this academic year') as Error & { statusCode?: number };
        err.statusCode = 409;
        throw err;
      }

      // Create new enrollment record
      const newEnrollment = await tx.studentEnrollment.create({
        data: {
          schoolId,
          studentId: data.studentId,
          classLevelId: data.newClassLevelId,
          streamId: data.newStreamId ?? null,
          academicYearId: data.newAcademicYearId,
          termId: data.newTermId ?? null,
          status: data.status,
        },
      });

      // If there was a current enrollment, update its status to PROMOTED
      if (currentEnrollment) {
        await tx.studentEnrollment.update({
          where: { id: currentEnrollment.id },
          data: { status: EnrollmentStatus.PROMOTED },
        });
      }

      // Update student's current class/stream
      await tx.student.update({
        where: { id: data.studentId },
        data: {
          classLevelId: data.newClassLevelId,
          streamId: data.newStreamId ?? null,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'StudentEnrollment',
        entityId: newEnrollment.id,
        before: currentEnrollment,
        after: newEnrollment,
        ipAddress: ip,
      });

      return newEnrollment;
    });
  }

  async transferStudent(schoolId: string, data: TransferStudentDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      // Verify student belongs to school
      const student = await tx.student.findFirst({
        where: { id: data.studentId, schoolId, deletedAt: null },
      });
      if (!student) {
        const err = new Error('Student not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Get current enrollment for the current term
      const currentEnrollment = await tx.studentEnrollment.findFirst({
        where: { studentId: data.studentId, term: { isCurrent: true } },
        orderBy: { createdAt: 'desc' },
        include: { term: true },
      });

      // If changing class level, verify it belongs to school
      if (data.newClassLevelId) {
        const classLevel = await tx.classLevel.findFirst({
          where: { id: data.newClassLevelId, schoolId },
        });
        if (!classLevel) {
          const err = new Error('Class level not found') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // If changing stream, verify it belongs to class level
      if (data.newStreamId) {
        const classLevelId = data.newClassLevelId ?? currentEnrollment?.classLevelId;
        const stream = await tx.stream.findFirst({
          where: { id: data.newStreamId, classLevelId },
        });
        if (!stream) {
          const err = new Error('Stream not found for this class level') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // Verify term if provided
      if (data.newTermId) {
        const academicYearId = currentEnrollment?.academicYearId;
        const term = await tx.term.findFirst({
          where: { id: data.newTermId, academicYearId },
        });
        if (!term) {
          const err = new Error('Term not found for this academic year') as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
      }

      // Create new enrollment record (mid-year transfer preserves history)
      const newEnrollment = await tx.studentEnrollment.create({
        data: {
          schoolId,
          studentId: data.studentId,
          classLevelId: data.newClassLevelId ?? currentEnrollment!.classLevelId,
          streamId: data.newStreamId ?? currentEnrollment?.streamId ?? null,
          academicYearId: currentEnrollment!.academicYearId,
          termId: data.newTermId ?? currentEnrollment?.termId ?? null,
          status: EnrollmentStatus.TRANSFERRED,
        },
      });

      // Update student's current class/stream
      await tx.student.update({
        where: { id: data.studentId },
        data: {
          classLevelId: data.newClassLevelId ?? student.classLevelId,
          streamId: data.newStreamId ?? student.streamId,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'StudentEnrollment',
        entityId: newEnrollment.id,
        before: currentEnrollment,
        after: newEnrollment,
        ipAddress: ip,
      });

      return newEnrollment;
    });
  }

  private async writeAuditLog(
    tx: any,
    log: {
      schoolId: string;
      userId: string;
      action: 'CREATE' | 'UPDATE' | 'DELETE';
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

export const enrollmentService = new EnrollmentService();