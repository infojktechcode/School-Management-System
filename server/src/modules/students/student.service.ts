import { StudentStatus, Gender, Prisma, AuditAction } from '@prisma/client';
import { Decimal } from 'decimal.js';
import type { CreateStudentDto, UpdateStudentDto, StudentQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class StudentService {
  private readonly validTransitions: Record<StudentStatus, StudentStatus[]> = {
    ACTIVE: ['GRADUATED', 'TRANSFERRED', 'SUSPENDED', 'WITHDRAWN'],
    SUSPENDED: ['ACTIVE', 'WITHDRAWN'],
    GRADUATED: [],
    TRANSFERRED: [],
    WITHDRAWN: ['ACTIVE'],
  };

  async findAll(schoolId: string, query: StudentQueryDto) {
    const { page, limit, search, status, classLevelId, gender } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.StudentWhereInput = {
      schoolId,
      deletedAt: null,
      ...(status && { status }),
      ...(classLevelId && { classLevelId }),
      ...(gender && { gender }),
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { middleName: { contains: search, mode: 'insensitive' } },
          { admissionNumber: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [students, total] = await Promise.all([
      prisma.student.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          classLevel: { select: { id: true, name: true, code: true } },
          stream: { select: { id: true, name: true, code: true } },
          guardians: {
            where: { isPrimary: true },
            include: { guardian: true },
            take: 1,
          },
        },
      }),
      prisma.student.count({ where }),
    ]);

    return {
      data: students,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const student = await prisma.student.findFirst({
      where: { id, schoolId, deletedAt: null },
      include: {
        classLevel: true,
        stream: true,
        campus: true,
        guardians: {
          include: { guardian: true },
          orderBy: { isPrimary: 'desc' },
        },
        enrollments: {
          include: { academicYear: true, term: true, classLevel: true, stream: true },
          orderBy: { academicYear: { startDate: 'desc' } },
        },
      },
    });

    if (!student) return null;
    return student;
  }

  async create(schoolId: string, data: CreateStudentDto, actorId: string, ip?: string) {
    const admissionNumber = data.admissionNumber.trim().toUpperCase();

    // Check for duplicate admission number within the school
    const existing = await prisma.student.findUnique({
      where: { schoolId_admissionNumber: { schoolId, admissionNumber } },
    });
    if (existing) {
      const err = new Error('Admission number already exists in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'ADMISSION_NUMBER_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          ...data,
          admissionNumber,
          dateOfBirth: new Date(data.dateOfBirth),
          schoolId,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Student',
        entityId: student.id,
        after: student,
        ipAddress: ip,
      });

      return student;
    });
  }

  async update(schoolId: string, id: string, data: UpdateStudentDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.student.findUnique({ where: { id } });
      if (!before || before.schoolId !== schoolId) return null;

      const updateData: Prisma.StudentUpdateInput = { ...data };
      if (data.dateOfBirth) updateData.dateOfBirth = new Date(data.dateOfBirth);
      if (data.admissionNumber) {
        updateData.admissionNumber = data.admissionNumber.trim().toUpperCase();
        // Check for duplicate on update
        const dup = await tx.student.findFirst({
          where: { schoolId, admissionNumber: updateData.admissionNumber as string, NOT: { id } },
        });
        if (dup) {
          const err = new Error('Admission number already exists in this school') as Error & { statusCode?: number };
          err.statusCode = 409;
          throw err;
        }
      }

      const student = await tx.student.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Student',
        entityId: id,
        before,
        after: student,
        ipAddress: ip,
      });

      return student;
    });
  }

  async updateStatus(schoolId: string, id: string, newStatus: StudentStatus, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.student.findUnique({ where: { id } });
      if (!before || before.schoolId !== schoolId) return null;

      const allowed = this.validTransitions[before.status] || [];
      if (!allowed.includes(newStatus)) {
        const err = new Error(`Invalid status transition from ${before.status} to ${newStatus}`) as Error & { statusCode?: number };
        err.statusCode = 400;
        throw err;
      }

      const student = await tx.student.update({
        where: { id },
        data: { status: newStatus },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Student',
        entityId: id,
        before: { status: before.status },
        after: { status: newStatus },
        ipAddress: ip,
      });

      return student;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.student.findUnique({ where: { id } });
      if (!before || before.schoolId !== schoolId) return false;

      await tx.student.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Student',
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

export const studentService = new StudentService();