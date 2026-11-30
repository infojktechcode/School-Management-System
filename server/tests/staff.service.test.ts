import { vi } from 'vitest';

// Use vi.hoisted to define mocks before vi.mock is hoisted
const mocks = vi.hoisted(() => {
  const mockPrisma = {
    staff: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
    },
    department: {
      findFirst: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(async (callback: (tx: typeof mockPrisma) => Promise<unknown>) => {
      return callback(mockPrisma);
    }),
  };
  return { mockPrisma };
});

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { staffService } from '../src/modules/staff/staff.service.js';
import { EmploymentType, AuditAction } from '@prisma/client';

const TEST_SCHOOL_ID = '00000000-0000-0000-0000-000000000001';
const TEST_ACTOR_ID = '00000000-0000-0000-0000-000000000002';

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const baseStaff = {
  id: uuid(),
  schoolId: TEST_SCHOOL_ID,
  userId: '00000000-0000-0000-0000-000000000010',
  departmentId: '00000000-0000-0000-0000-000000000020',
  staffNumber: 'STAFF-001',
  jobTitle: 'Administrative Assistant',
  employmentType: EmploymentType.PERMANENT,
  dateJoined: new Date('2024-01-15'),
  isActive: true,
  createdAt: new Date('2024-01-15T08:00:00.000Z'),
  updatedAt: new Date('2024-01-15T08:00:00.000Z'),
  deletedAt: null,
};

const baseUser = {
  id: '00000000-0000-0000-0000-000000000010',
  schoolId: TEST_SCHOOL_ID,
  email: 'staff@example.com',
  firstName: 'Jane',
  lastName: 'Doe',
  isActive: true,
  deletedAt: null,
};

const baseDepartment = {
  id: '00000000-0000-0000-0000-000000000020',
  schoolId: TEST_SCHOOL_ID,
  name: 'Administration',
  code: 'ADMIN',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => {
    return callback(mocks.mockPrisma);
  });
});

describe('StaffService', () => {
  describe('findAll', () => {
    it('returns paginated staff with filters', async () => {
      const staff = [
        baseStaff,
        { ...baseStaff, id: uuid(), staffNumber: 'STAFF-002' },
      ];
      mocks.mockPrisma.staff.findMany.mockResolvedValue(staff);
      mocks.mockPrisma.staff.count.mockResolvedValue(2);

      const result = await staffService.findAll(TEST_SCHOOL_ID, { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(mocks.mockPrisma.staff.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, deletedAt: null }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('applies departmentId, employmentType, isActive, and search filters', async () => {
      mocks.mockPrisma.staff.findMany.mockResolvedValue([]);
      mocks.mockPrisma.staff.count.mockResolvedValue(0);

      await staffService.findAll(TEST_SCHOOL_ID, {
        page: 1,
        limit: 10,
        departmentId: 'dept-1',
        employmentType: EmploymentType.CONTRACT,
        isActive: true,
        search: 'Jane',
      });

      expect(mocks.mockPrisma.staff.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            schoolId: TEST_SCHOOL_ID,
            deletedAt: null,
            departmentId: 'dept-1',
            employmentType: EmploymentType.CONTRACT,
            isActive: true,
            OR: expect.any(Array),
          }),
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns staff with relations when found', async () => {
      const staffWithRelations = {
        ...baseStaff,
        user: { ...baseUser },
        department: { ...baseDepartment },
        teacher: null,
      };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(staffWithRelations);

      const result = await staffService.findById(TEST_SCHOOL_ID, baseStaff.id);

      expect(result).toEqual(staffWithRelations);
      expect(mocks.mockPrisma.staff.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseStaff.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }),
      );
    });

    it('returns null for non-existent or wrong-school staff', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null);

      const result = await staffService.findById(TEST_SCHOOL_ID, uuid());
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted staff', async () => {
      // The service queries with deletedAt: null, so a soft-deleted staff won't be found
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null);

      const result = await staffService.findById(TEST_SCHOOL_ID, baseStaff.id);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates a staff with valid data and writes audit log', async () => {
      const input = {
        staffNumber: 'NEW-001',
        userId: baseUser.id,
        departmentId: baseDepartment.id,
        jobTitle: 'Office Manager',
        employmentType: EmploymentType.PERMANENT,
        dateJoined: '2024-02-01',
        isActive: true,
      };
      const created = { ...baseStaff, ...input, id: uuid(), schoolId: TEST_SCHOOL_ID, dateJoined: new Date(input.dateJoined) };
      
      // Call sequence: staff.findFirst (dup check) -> user.findFirst -> staff.findFirst (user linked) -> department.findFirst -> staff.create -> auditLog.create
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(null)  // duplicate check
        .mockResolvedValueOnce(null); // user linked check (inside transaction)
      mocks.mockPrisma.user.findFirst.mockResolvedValue(baseUser);
      mocks.mockPrisma.department.findFirst.mockResolvedValue(baseDepartment);
      mocks.mockPrisma.staff.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID, '127.0.0.1');

      expect(result.id).toBeDefined();
      expect(result.staffNumber).toBe('NEW-001');
      expect(result.employmentType).toBe(EmploymentType.PERMANENT);
      expect(mocks.mockPrisma.staff.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ schoolId: TEST_SCHOOL_ID, staffNumber: 'NEW-001' }) }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CREATE',
            entity: 'Staff',
            entityId: result.id,
            schoolId: TEST_SCHOOL_ID,
          }),
        }),
      );
    });

    it('normalizes staffNumber to uppercase and trims', async () => {
      const input = {
        staffNumber: '  lower-case-001  ',
        userId: baseUser.id,
        departmentId: baseDepartment.id,
        employmentType: EmploymentType.PERMANENT,
      };
      const created = { ...baseStaff, id: uuid(), staffNumber: 'LOWER-CASE-001' };
      
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.user.findFirst.mockResolvedValue(baseUser);
      mocks.mockPrisma.department.findFirst.mockResolvedValue(baseDepartment);
      mocks.mockPrisma.staff.create.mockResolvedValue(created);

      const result = await staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.staffNumber).toBe('LOWER-CASE-001');
    });

    it('rejects duplicate staffNumber in same school with 409 STAFF_NUMBER_DUPLICATE', async () => {
      const input = { staffNumber: 'DUP-001', userId: baseUser.id, departmentId: baseDepartment.id, employmentType: EmploymentType.PERMANENT };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(baseStaff); // duplicate found on first call (outside transaction)

      await expect(staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'STAFF_NUMBER_DUPLICATE',
      });
      expect(mocks.mockPrisma.staff.create).not.toHaveBeenCalled();
    });

    it('rejects unknown user with 404', async () => {
      const input = { staffNumber: 'NEW-001', userId: 'unknown-user-id', departmentId: baseDepartment.id, employmentType: EmploymentType.PERMANENT };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.user.findFirst.mockResolvedValue(null); // user not found

      await expect(staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'USER_NOT_FOUND',
      });
    });

    it('rejects user from another school with 404', async () => {
      const input = { staffNumber: 'NEW-001', userId: baseUser.id, departmentId: baseDepartment.id, employmentType: EmploymentType.PERMANENT };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null); // duplicate check passes
      mocks.mockPrisma.user.findFirst.mockResolvedValue(null); // user not found in this school (query includes schoolId)

      await expect(staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'USER_NOT_FOUND',
      });
    });

    it('rejects user already linked to another staff with 409', async () => {
      const input = { staffNumber: 'NEW-001', userId: baseUser.id, departmentId: baseDepartment.id, employmentType: EmploymentType.PERMANENT };
      const otherStaff = { ...baseStaff, id: uuid(), staffNumber: 'OTHER-001' };
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(null)  // duplicate check passes
        .mockResolvedValueOnce(otherStaff); // user linked check fails
      mocks.mockPrisma.user.findFirst.mockResolvedValue(baseUser);

      await expect(staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 409,
        code: 'USER_ALREADY_LINKED',
      });
    });

    it('rejects department from another school with 404', async () => {
      const input = { staffNumber: 'NEW-001', userId: baseUser.id, departmentId: 'other-dept-id', employmentType: EmploymentType.PERMANENT };
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.user.findFirst.mockResolvedValue(baseUser);
      mocks.mockPrisma.department.findFirst.mockResolvedValue(null); // department not found in this school

      await expect(staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID)).rejects.toMatchObject({
        statusCode: 404,
        code: 'DEPARTMENT_NOT_FOUND',
      });
    });

    it('allows create without departmentId', async () => {
      const input = { staffNumber: 'NEW-001', userId: baseUser.id, employmentType: EmploymentType.PERMANENT };
      const created = { ...baseStaff, id: uuid(), staffNumber: 'NEW-001', departmentId: null };
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mocks.mockPrisma.user.findFirst.mockResolvedValue(baseUser);
      mocks.mockPrisma.staff.create.mockResolvedValue(created);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffService.create(TEST_SCHOOL_ID, input, TEST_ACTOR_ID);
      expect(result.departmentId).toBeNull();
      expect(mocks.mockPrisma.department.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates staff fields and writes audit log', async () => {
      const existing = { ...baseStaff };
      const updated = { ...baseStaff, jobTitle: 'Senior Office Manager', isActive: false };
      
      // Call sequence: staff.findFirst (existing) -> staff.findFirst (dup check, not called since no staffNumber change) 
      // -> staff.update -> auditLog.create
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.staff.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffService.update(TEST_SCHOOL_ID, baseStaff.id, { jobTitle: 'Senior Office Manager', isActive: false }, TEST_ACTOR_ID);

      expect(result?.jobTitle).toBe('Senior Office Manager');
      expect(result?.isActive).toBe(false);
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            entity: 'Staff',
            before: expect.objectContaining({ jobTitle: 'Administrative Assistant' }),
            after: expect.objectContaining({ jobTitle: 'Senior Office Manager' }),
          }),
        }),
      );
    });

    it('normalizes staffNumber to uppercase on update', async () => {
      const existing = { ...baseStaff };
      const updated = { ...baseStaff, staffNumber: 'UPDATED-001' };
      
      // Call sequence: staff.findFirst (existing) -> staff.findFirst (dup check) -> staff.update -> auditLog.create
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(existing)  // existing staff
        .mockResolvedValueOnce(null);     // duplicate check
      mocks.mockPrisma.staff.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffService.update(TEST_SCHOOL_ID, baseStaff.id, { staffNumber: '  updated-001  ' }, TEST_ACTOR_ID);
      expect(result?.staffNumber).toBe('UPDATED-001');
    });

    it('rejects duplicate staffNumber on update with 409', async () => {
      const existing = { ...baseStaff };
      const duplicateStaff = { ...baseStaff, id: uuid(), staffNumber: 'DUP-001' };
      
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(existing)      // existing staff
        .mockResolvedValueOnce(duplicateStaff); // duplicate check fails

      await expect(staffService.update(TEST_SCHOOL_ID, baseStaff.id, { staffNumber: 'DUP-001' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'STAFF_NUMBER_DUPLICATE' });
    });

    it('returns null for wrong school', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await staffService.update(TEST_SCHOOL_ID, baseStaff.id, { jobTitle: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('returns null for soft-deleted staff', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await staffService.update(TEST_SCHOOL_ID, baseStaff.id, { jobTitle: 'X' }, TEST_ACTOR_ID);
      expect(result).toBeNull();
    });

    it('re-runs user link checks when changing userId', async () => {
      const existing = { ...baseStaff };
      const newUser = { ...baseUser, id: 'new-user-id' };
      const updated = { ...baseStaff, userId: newUser.id };
      
      // Call sequence: staff.findFirst (existing) -> user.findFirst (new user) -> staff.findFirst (user linked) -> staff.update -> auditLog.create
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(existing)  // existing staff
        .mockResolvedValueOnce(null);     // user linked check (no conflict)
      mocks.mockPrisma.user.findFirst.mockResolvedValue(newUser);
      mocks.mockPrisma.staff.update.mockResolvedValue(updated);
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffService.update(TEST_SCHOOL_ID, baseStaff.id, { userId: newUser.id }, TEST_ACTOR_ID);
      expect(result?.userId).toBe(newUser.id);
      expect(mocks.mockPrisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: newUser.id, schoolId: TEST_SCHOOL_ID, deletedAt: null } }));
    });

    it('rejects unknown user on userId change with 404', async () => {
      const existing = { ...baseStaff };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.user.findFirst.mockResolvedValue(null);

      await expect(staffService.update(TEST_SCHOOL_ID, baseStaff.id, { userId: 'unknown-user-id' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejects user from another school on userId change with 404', async () => {
      const existing = { ...baseStaff };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.user.findFirst.mockResolvedValue(null); // user not found in this school

      await expect(staffService.update(TEST_SCHOOL_ID, baseStaff.id, { userId: 'other-school-user-id' }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejects user already linked to another staff on userId change with 409', async () => {
      const existing = { ...baseStaff };
      const newUser = { ...baseUser, id: 'new-user-id' };
      const otherStaff = { ...baseStaff, id: uuid(), userId: newUser.id };
      
      mocks.mockPrisma.staff.findFirst
        .mockResolvedValueOnce(existing)  // existing staff
        .mockResolvedValueOnce(otherStaff); // user linked check fails
      mocks.mockPrisma.user.findFirst.mockResolvedValue(newUser);

      await expect(staffService.update(TEST_SCHOOL_ID, baseStaff.id, { userId: newUser.id }, TEST_ACTOR_ID))
        .rejects.toMatchObject({ statusCode: 409, code: 'USER_ALREADY_LINKED' });
    });
  });

  describe('softDelete', () => {
    it('soft deletes staff and writes DELETE audit log', async () => {
      const existing = { ...baseStaff };
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(existing);
      mocks.mockPrisma.staff.update.mockResolvedValue({ ...existing, deletedAt: new Date() });
      mocks.mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await staffService.softDelete(TEST_SCHOOL_ID, baseStaff.id, TEST_ACTOR_ID);

      expect(result).toBe(true);
      expect(mocks.mockPrisma.staff.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: baseStaff.id }, data: { deletedAt: expect.any(Date) } }),
      );
      expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'DELETE', entity: 'Staff', entityId: baseStaff.id }),
        }),
      );
    });

    it('returns false for wrong school', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await staffService.softDelete(TEST_SCHOOL_ID, baseStaff.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for non-existent staff', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null);

      const result = await staffService.softDelete(TEST_SCHOOL_ID, uuid(), TEST_ACTOR_ID);
      expect(result).toBe(false);
    });

    it('returns false for soft-deleted staff', async () => {
      mocks.mockPrisma.staff.findFirst.mockResolvedValue(null); // not found with schoolId + deletedAt: null

      const result = await staffService.softDelete(TEST_SCHOOL_ID, baseStaff.id, TEST_ACTOR_ID);
      expect(result).toBe(false);
    });
  });
});