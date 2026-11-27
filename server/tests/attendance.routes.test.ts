import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    attendance: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    student: { findFirst: vi.fn(), findMany: vi.fn() },
    classLevel: { findFirst: vi.fn() },
    term: { findFirst: vi.fn() },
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
        'attendance:read',
        'attendance:create',
        'attendance:bulk_create',
        'attendance:update',
        'attendance:delete',
      ],
    };
    next();
  },
}));

import request from 'supertest';
import express from 'express';
import { describe, beforeEach, expect, it } from 'vitest';
import { attendanceRoutes } from '../src/modules/attendance/attendance.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const app = express();
app.use(express.json());
app.use('/api/v1/attendance', attendanceRoutes);
app.use(errorHandler);

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const STUDENT = '00000000-0000-0000-0000-000000000010';
const CLASS_LEVEL = '00000000-0000-0000-0000-000000000020';
const TERM = '00000000-0000-0000-0000-000000000030';

beforeEach(() => vi.resetAllMocks());

describe('attendance routes (HTTP)', () => {
  it('resolves tenant from the authenticated user so requests reach handlers', async () => {
    mocks.mockPrisma.attendance.findMany.mockResolvedValue([]);
    mocks.mockPrisma.attendance.count.mockResolvedValue(0);

    const response = await request(app).get('/api/v1/attendance');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: [] });
    expect(mocks.mockPrisma.attendance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL }) }),
    );
  });

  it('returns HTTP 409 with ATTENDANCE_DUPLICATE on duplicate student/date', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT, schoolId: SCHOOL });
    mocks.mockPrisma.classLevel.findFirst.mockResolvedValue({ id: CLASS_LEVEL, schoolId: SCHOOL });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: TERM });
    mocks.mockPrisma.attendance.findFirst.mockResolvedValue({ id: 'existing', studentId: STUDENT });

    const response = await request(app).post('/api/v1/attendance').send({
      studentId: STUDENT,
      classLevelId: CLASS_LEVEL,
      termId: TERM,
      date: '2024-01-15',
      status: 'PRESENT',
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'ATTENDANCE_DUPLICATE' });
    expect(mocks.mockPrisma.attendance.create).not.toHaveBeenCalled();
  });

  it('returns HTTP 404 with STUDENT_NOT_FOUND for a student outside the school', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue(null);

    const response = await request(app).post('/api/v1/attendance').send({
      studentId: STUDENT,
      classLevelId: CLASS_LEVEL,
      termId: TERM,
      date: '2024-01-15',
      status: 'PRESENT',
    });

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: 'STUDENT_NOT_FOUND' });
  });
});