import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    staffAttendance: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    staff: { findFirst: vi.fn(), findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
  };
  return { mockPrisma };
});

vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));
vi.mock('../src/middleware/auth.js', () => ({
  authenticate: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = {
      id: '00000000-0000-0000-0000-000000000002',
      schoolId: '00000000-0000-0000-0000-000000000001',
      roles: ['SCHOOL_ADMIN'],
      permissions: [
        'staff_attendance:read',
        'staff_attendance:create',
        'staff_attendance:bulk_create',
        'staff_attendance:update',
        'staff_attendance:delete',
      ],
    };
    next();
  },
}));

import request from 'supertest';
import express from 'express';
import { describe, beforeEach, expect, it } from 'vitest';
import { staffAttendanceRoutes } from '../src/modules/staff-attendance/staff-attendance.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const app = express();
app.use(express.json());
app.use('/api/v1/staff-attendance', staffAttendanceRoutes);
app.use(errorHandler);

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const STAFF = '00000000-0000-0000-0000-000000000010';

beforeEach(() => vi.resetAllMocks());

describe('staff attendance routes (HTTP)', () => {
  it('resolves tenant and lists records', async () => {
    mocks.mockPrisma.staffAttendance.findMany.mockResolvedValue([]);
    mocks.mockPrisma.staffAttendance.count.mockResolvedValue(0);

    const response = await request(app).get('/api/v1/staff-attendance');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: [] });
    expect(mocks.mockPrisma.staffAttendance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL }) }),
    );
  });

  it('returns 409 STAFF_ATTENDANCE_DUPLICATE', async () => {
    mocks.mockPrisma.staff.findFirst.mockResolvedValue({ id: STAFF, schoolId: SCHOOL });
    mocks.mockPrisma.staffAttendance.findFirst.mockResolvedValue({ id: 'existing' });

    const response = await request(app).post('/api/v1/staff-attendance').send({
      staffId: STAFF,
      date: '2024-01-15',
      status: 'PRESENT',
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'STAFF_ATTENDANCE_DUPLICATE' });
  });

  it('returns 400 INVALID_TIME_RANGE for clockOut before clockIn', async () => {
    mocks.mockPrisma.staff.findFirst.mockResolvedValue({ id: STAFF, schoolId: SCHOOL });
    const response = await request(app).post('/api/v1/staff-attendance').send({
      staffId: STAFF,
      date: '2024-01-15',
      clockIn: '17:00',
      clockOut: '08:00',
      status: 'PRESENT',
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ success: false, code: 'INVALID_TIME_RANGE' });
    expect(mocks.mockPrisma.staffAttendance.create).not.toHaveBeenCalled();
  });

  it('returns 404 STAFF_NOT_FOUND', async () => {
    mocks.mockPrisma.staff.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/api/v1/staff-attendance').send({
      staffId: STAFF,
      date: '2024-01-15',
      status: 'PRESENT',
    });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: 'STAFF_NOT_FOUND' });
  });
});