import { EmploymentType, Prisma, AuditAction } from '@prisma/client';
import type { CreateStaffDto, UpdateStaffDto, StaffQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

export class StaffService {
  async findAll(schoolId: string, query: StaffQueryDto) {
    const { page, limit, search, departmentId, employmentType, isActive } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.StaffWhereInput = {
      schoolId,
      deletedAt: null,
      ...(departmentId && { departmentId }),
      ...(employmentType && { employmentType }),
      ...(typeof isActive === 'boolean' && { isActive }),
      ...(search && {
        OR: [
          { staffNumber: { contains: search, mode: 'insensitive' } },
          { jobTitle: { contains: search, mode: 'insensitive' } },
          { user: { firstName: { contains: search, mode: 'insensitive' } } },
          { user: { lastName: { contains: search, mode: 'insensitive' } } },
          { user: { middleName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [staff, total] = await Promise.all([
      prisma.staff.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, firstName: true, middleName: true, lastName: true, email: true, isActive: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      }),
      prisma.staff.count({ where }),
    ]);

    return {
      data: staff,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(schoolId: string, id: string) {
    const staff = await prisma.staff.findFirst({
      where: { id, schoolId, deletedAt: null },
      include: {
        user: true,
        department: true,
        teacher: { select: { id: true, employeeNumber: true, isActive: true } },
      },
    });

    if (!staff) return null;
    return staff;
  }

  async create(schoolId: string, data: CreateStaffDto, actorId: string, ip?: string) {
    const staffNumber = data.staffNumber.trim().toUpperCase();

    // Check for duplicate staffNumber within the school
    const existing = await prisma.staff.findFirst({
      where: { schoolId, staffNumber },
    });
    if (existing) {
      const err = new Error('Staff number already exists in this school') as Error & { statusCode?: number; code?: string };
      err.statusCode = 409;
      err.code = 'STAFF_NUMBER_DUPLICATE';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      // Validate user exists in the same school and is not soft-deleted
      const user = await tx.user.findFirst({
        where: { id: data.userId, schoolId, deletedAt: null },
      });
      if (!user) {
        const err = new Error('User not found in this school') as Error & { statusCode?: number; code?: string };
        err.statusCode = 404;
        err.code = 'USER_NOT_FOUND';
        throw err;
      }

      // Check if user is already linked to another staff
      const userLinked = await tx.staff.findFirst({
        where: { userId: data.userId, NOT: { id: '' } }, // id will be generated, so NOT { id: '' } matches all
      });
      if (userLinked) {
        const err = new Error('User is already linked to another staff member') as Error & { statusCode?: number; code?: string };
        err.statusCode = 409;
        err.code = 'USER_ALREADY_LINKED';
        throw err;
      }

      // Validate department if provided
      if (data.departmentId) {
        const department = await tx.department.findFirst({
          where: { id: data.departmentId, schoolId },
        });
        if (!department) {
          const err = new Error('Department not found in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 404;
          err.code = 'DEPARTMENT_NOT_FOUND';
          throw err;
        }
      }

      const staff = await tx.staff.create({
        data: {
          ...data,
          staffNumber,
          schoolId,
          dateJoined: data.dateJoined ? new Date(data.dateJoined) : new Date(),
        },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'Staff',
        entityId: staff.id,
        after: staff,
        ipAddress: ip,
      });

      return staff;
    });
  }

  async update(schoolId: string, id: string, data: UpdateStaffDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.staff.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      const updateData: Prisma.StaffUpdateInput = { ...data };
      if (data.dateJoined) updateData.dateJoined = new Date(data.dateJoined);
      if (data.staffNumber) {
        updateData.staffNumber = data.staffNumber.trim().toUpperCase();
        // Check for duplicate on update
        const dup = await tx.staff.findFirst({
          where: { schoolId, staffNumber: updateData.staffNumber as string, NOT: { id } },
        });
        if (dup) {
          const err = new Error('Staff number already exists in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'STAFF_NUMBER_DUPLICATE';
          throw err;
        }
      }

      // If userId is being changed, re-run user validation checks
      if (data.userId && data.userId !== before.userId) {
        const user = await tx.user.findFirst({
          where: { id: data.userId, schoolId, deletedAt: null },
        });
        if (!user) {
          const err = new Error('User not found in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 404;
          err.code = 'USER_NOT_FOUND';
          throw err;
        }

        const userLinked = await tx.staff.findFirst({
          where: { userId: data.userId, NOT: { id } },
        });
        if (userLinked) {
          const err = new Error('User is already linked to another staff member') as Error & { statusCode?: number; code?: string };
          err.statusCode = 409;
          err.code = 'USER_ALREADY_LINKED';
          throw err;
        }
      }

      // Validate department if being changed
      if (data.departmentId && data.departmentId !== before.departmentId) {
        const department = await tx.department.findFirst({
          where: { id: data.departmentId, schoolId },
        });
        if (!department) {
          const err = new Error('Department not found in this school') as Error & { statusCode?: number; code?: string };
          err.statusCode = 404;
          err.code = 'DEPARTMENT_NOT_FOUND';
          throw err;
        }
      }

      const staff = await tx.staff.update({
        where: { id },
        data: updateData,
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'Staff',
        entityId: id,
        before,
        after: staff,
        ipAddress: ip,
      });

      return staff;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.staff.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;

      await tx.staff.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'Staff',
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

export const staffService = new StaffService();