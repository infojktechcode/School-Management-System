import { Guardian, RelationshipType, Prisma, AuditAction } from '@prisma/client';
import type { CreateGuardianDto, UpdateGuardianDto, GuardianQueryDto, LinkGuardianDto, UpdateLinkDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class GuardianService {
  async findAll(schoolId: string, query: GuardianQueryDto) {
    const { page, limit, search, relationship } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.GuardianWhereInput = {
      schoolId,
      deletedAt: null,
      ...(relationship && { relationship }),
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search } },
          { email: { contains: search, mode: 'insensitive' } },
          { nationalId: { contains: search } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      prisma.guardian.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          students: {
            where: { student: { deletedAt: null } },
            include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } } },
          },
        },
      }),
      prisma.guardian.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    return prisma.guardian.findFirst({
      where: { id, schoolId, deletedAt: null },
      include: {
        students: {
          where: { student: { deletedAt: null } },
          include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true, classLevelId: true } } },
        },
        user: { select: { id: true, email: true, firstName: true, lastName: true, phone: true, avatarUrl: true } },
      },
    });
  }

  async create(schoolId: string, data: CreateGuardianDto, actorId: string, ip?: string) {
    if (data.userId) {
      const existing = await prisma.guardian.findFirst({
        where: { schoolId, userId: data.userId, deletedAt: null },
      });
      if (existing) {
        const err = new Error('User already linked to a guardian in this school') as Error & { statusCode: number };
        err.statusCode = 409;
        throw err;
      }
    }

    const guardian = await prisma.guardian.create({
      data: { ...data, schoolId },
    });

    await this.writeAuditLog(prisma, { schoolId, userId: actorId, action: AuditAction.CREATE, entity: 'Guardian', entityId: guardian.id, after: guardian, ipAddress: ip });

    return guardian;
  }

  async update(schoolId: string, id: string, data: UpdateGuardianDto, actorId: string, ip?: string) {
    const existing = await prisma.guardian.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!existing) return null;

    if (data.userId && data.userId !== existing.userId) {
      const conflict = await prisma.guardian.findFirst({ where: { schoolId, userId: data.userId, deletedAt: null } });
      if (conflict) {
        const err = new Error('User already linked to a guardian in this school') as Error & { statusCode: number };
        err.statusCode = 409;
        throw err;
      }
    }

    const guardian = await prisma.guardian.update({
      where: { id },
      data,
    });

    await this.writeAuditLog(prisma, { schoolId, userId: actorId, action: AuditAction.UPDATE, entity: 'Guardian', entityId: id, before: existing, after: guardian, ipAddress: ip });

    return guardian;
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    const existing = await prisma.guardian.findFirst({ where: { id, schoolId, deletedAt: null } });
    if (!existing) return false;

    await prisma.$transaction(async (tx) => {
      await tx.guardian.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, { schoolId, userId: actorId, action: AuditAction.DELETE, entity: 'Guardian', entityId: id, before: existing, ipAddress: ip });
    });

    return true;
  }

  async linkStudent(schoolId: string, data: LinkGuardianDto, actorId: string, ip?: string) {
    const { studentId, guardianId, isPrimary } = data;

    const [student, guardian] = await Promise.all([
      prisma.student.findFirst({ where: { id: studentId, schoolId, deletedAt: null } }),
      prisma.guardian.findFirst({ where: { id: guardianId, schoolId, deletedAt: null } }),
    ]);

    if (!student || !guardian) {
      const err = new Error('Student or Guardian not found in this school') as Error & { statusCode: number };
      err.statusCode = 404;
      throw err;
    }

    if (isPrimary) {
      await prisma.studentGuardian.updateMany({
        where: { studentId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const link = await prisma.studentGuardian.upsert({
      where: { studentId_guardianId: { studentId, guardianId } },
      update: { isPrimary },
      create: { studentId, guardianId, isPrimary },
    });

    await this.writeAuditLog(prisma, { schoolId, userId: actorId, action: AuditAction.CREATE, entity: 'StudentGuardian', entityId: link.id, after: link, ipAddress: ip });

    return link;
  }

  async unlinkStudent(schoolId: string, studentId: string, guardianId: string, actorId: string, ip?: string) {
    const link = await prisma.studentGuardian.findUnique({ where: { studentId_guardianId: { studentId, guardianId } } });
    if (!link) return false;

    const student = await prisma.student.findFirst({ where: { id: studentId, schoolId, deletedAt: null } });
    if (!student) return false;

    await prisma.$transaction(async (tx) => {
      await tx.studentGuardian.delete({ where: { studentId_guardianId: { studentId, guardianId } } });
      await this.writeAuditLog(tx, { schoolId, userId: actorId, action: AuditAction.DELETE, entity: 'StudentGuardian', entityId: `${studentId}:${guardianId}`, before: link, ipAddress: ip });
    });

    return true;
  }

  async setPrimary(schoolId: string, studentId: string, guardianId: string, actorId: string, ip?: string) {
    const [student, guardian] = await Promise.all([
      prisma.student.findFirst({ where: { id: studentId, schoolId, deletedAt: null } }),
      prisma.guardian.findFirst({ where: { id: guardianId, schoolId, deletedAt: null } }),
    ]);
    if (!student || !guardian) {
      const err = new Error('Student or Guardian not found in this school') as Error & { statusCode: number };
      err.statusCode = 404;
      throw err;
    }

    const link = await prisma.studentGuardian.findUnique({ where: { studentId_guardianId: { studentId, guardianId } } });
    if (!link) {
      const err = new Error('Guardian not linked to this student') as Error & { statusCode: number };
      err.statusCode = 404;
      throw err;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.studentGuardian.updateMany({ where: { studentId, isPrimary: true }, data: { isPrimary: false } });
      const result = await tx.studentGuardian.update({
        where: { studentId_guardianId: { studentId, guardianId } },
        data: { isPrimary: true },
      });
      await this.writeAuditLog(tx, { schoolId, userId: actorId, action: AuditAction.UPDATE, entity: 'StudentGuardian', entityId: result.id, before: link, after: result, ipAddress: ip });
      return result;
    });

    return updated;
  }

  async getStudentGuardians(schoolId: string, studentId: string) {
    const student = await prisma.student.findFirst({ where: { id: studentId, schoolId, deletedAt: null } });
    if (!student) return [];

    return prisma.studentGuardian.findMany({
      where: { studentId },
      include: { guardian: true },
      orderBy: { isPrimary: 'desc' },
    });
  }

  async getGuardianStudents(schoolId: string, guardianId: string) {
    const guardian = await prisma.guardian.findFirst({ where: { id: guardianId, schoolId, deletedAt: null } });
    if (!guardian) return [];

    return prisma.studentGuardian.findMany({
      where: { guardianId },
      include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true, classLevelId: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async writeAuditLog(
    tx: any,
    log: { schoolId: string; userId: string; action: AuditAction; entity: string; entityId: string; before?: unknown; after?: unknown; ipAddress?: string }
  ) {
    await tx.auditLog.create({ data: log });
  }
}

export const guardianService = new GuardianService();
