import { AuditAction } from '@prisma/client';
import type { CreateGuardianDto, UpdateGuardianDto, GuardianQueryDto } from '@school-mgmt/shared';
import { RelationshipType } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class GuardianService {
  async findAll(schoolId: string, studentId: string, query: GuardianQueryDto) {
    const page = query.page;
    const limit = query.limit;
    const skip = (page - 1) * limit;

    const where: any = {
      students: {
        some: {
          studentId,
        },
      },
      ...(query.relationship && { relationship: query.relationship }),
      ...(query.search && {
        OR: [
          { firstName: { contains: query.search, mode: 'insensitive' } },
          { lastName: { contains: query.search, mode: 'insensitive' } },
          { phone: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      prisma.guardian.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.guardian.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, guardianId: string) {
    return prisma.guardian.findFirst({
      where: {
        id: guardianId,
        students: { some: { student: { schoolId } } },
      },
      include: {
        students: {
          select: {
            student: {
              select: { id: true, admissionNumber: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });
  }

  async create(schoolId: string, data: CreateGuardianDto, actorId: string, ipAddress?: string) {
    const guardian = await prisma.$transaction(async (tx) => {
      const created = await tx.guardian.create({
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          relationship: data.relationship,
          phone: data.phone,
          alternatePhone: data.alternatePhone,
          email: data.email,
          nationalId: data.nationalId,
          occupation: data.occupation,
          address: data.address,
          schoolId: schoolId,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as any,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: AuditAction.CREATE,
        entity: 'Guardian',
        entityId: created.id,
        after: created,
        ipAddress,
      });

      return created;
    });

    return guardian;
  }

  async update(
    schoolId: string,
    guardianId: string,
    data: UpdateGuardianDto,
    actorId: string,
    ipAddress?: string
  ) {
    const existing = await prisma.guardian.findFirst({
      where: {
        id: guardianId,
        students: { some: { student: { schoolId } } },
      },
    });
    if (!existing) {
      return null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.guardian.update({
        where: { id: guardianId },
        data: {
          firstName: data.firstName ?? existing.firstName,
          lastName: data.lastName ?? existing.lastName,
          relationship: data.relationship ?? existing.relationship,
          phone: data.phone ?? existing.phone,
          alternatePhone: data.alternatePhone ?? existing.alternatePhone,
          email: data.email ?? existing.email,
          nationalId: data.nationalId ?? existing.nationalId,
          occupation: data.occupation ?? existing.occupation,
          address: data.address ?? existing.address,
          updatedAt: new Date(),
        } as any,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: AuditAction.UPDATE,
        entity: 'Guardian',
        entityId: guardianId,
        before: existing,
        after: result,
        ipAddress,
      });

      return result;
    });

    return updated;
  }

  async linkStudent(
    schoolId: string,
    guardianId: string,
    studentId: string,
    isPrimary: boolean,
    actorId: string,
    ipAddress?: string
  ) {
    // Verify student exists and belongs to school
    const student = await prisma.student.findFirst({
      where: { id: studentId, schoolId, deletedAt: null },
    });
    if (!student) {
      return null;
    }

    // If setting as primary, unset any existing primary for this student
    if (isPrimary) {
      await prisma.studentGuardian.updateMany({
        where: { studentId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const link = await prisma.$transaction(async (tx) => {
      const result = await tx.studentGuardian.create({
        data: {
          studentId,
          guardianId,
          isPrimary,
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: AuditAction.CREATE,
        entity: 'StudentGuardian',
        entityId: result.id,
        after: result,
        ipAddress,
      });

      return result;
    });

    return link;
  }

  async updateLink(
    schoolId: string,
    studentId: string,
    guardianId: string,
    data: { isPrimary: boolean },
    actorId: string,
    ipAddress?: string
  ) {
    // Verify the student-guardian link exists and student belongs to school
    const existing = await prisma.studentGuardian.findFirst({
      where: {
        studentId,
        guardianId,
        student: { schoolId },
      },
    });
    if (!existing) {
      return null;
    }

    // If setting as primary, unset any existing primary for this student
    if (data.isPrimary) {
      await prisma.studentGuardian.updateMany({
        where: { studentId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.studentGuardian.update({
        where: { id: existing.id },
        data,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: AuditAction.UPDATE,
        entity: 'StudentGuardian',
        entityId: existing.id,
        before: existing,
        after: result,
        ipAddress,
      });

      return result;
    });

    return updated;
  }

  async deleteLink(
    schoolId: string,
    studentId: string,
    guardianId: string,
    actorId: string,
    ipAddress?: string
  ) {
    // Verify the student-guardian link exists and student belongs to school
    const existing = await prisma.studentGuardian.findFirst({
      where: {
        studentId,
        guardianId,
        student: { schoolId },
      },
    });
    if (!existing) {
      return false;
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentGuardian.delete({ where: { id: existing.id } });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: AuditAction.DELETE,
        entity: 'StudentGuardian',
        entityId: existing.id,
        before: existing,
        ipAddress,
      });
    });

    return true;
  }

  async delete(schoolId: string, guardianId: string, actorId: string, ipAddress?: string) {
    const existing = await prisma.guardian.findFirst({
      where: { id: guardianId, school: { id: schoolId } },
    });
    if (!existing) {
      return false;
    }

    await prisma.$transaction(async (tx) => {
      await tx.guardian.delete({ where: { id: guardianId } });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: AuditAction.DELETE,
        entity: 'Guardian',
        entityId: guardianId,
        before: existing,
        ipAddress,
      });
    });

    return true;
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
        schoolId: log.schoolId,
        userId: log.userId,
        action: log.action,
        entity: log.entity,
        entityId: log.entityId,
        before: log.before as any,
        after: log.after as any,
        ipAddress: log.ipAddress,
      },
    });
  }
}

export const guardianService = new GuardianService();