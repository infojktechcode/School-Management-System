import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    examination: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    examinationSubject: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    mark: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    academicYear: { findFirst: vi.fn() },
    term: { findFirst: vi.fn() },
    student: { findFirst: vi.fn(), findMany: vi.fn() },
    subject: { findFirst: vi.fn() },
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
        'examination:read', 'examination:create', 'examination:update', 'examination:delete',
        'examination_subject:read', 'examination_subject:create',
        'mark:read', 'mark:create', 'mark:bulk_create', 'mark:update', 'mark:delete',
      ],
    };
    next();
  },
}));

import request from 'supertest';
import express from 'express';
import { describe, beforeEach, expect, it } from 'vitest';
import { examinationRoutes } from '../src/modules/examination/examination.routes.js';
import { markRoutes } from '../src/modules/examination/mark.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const app = express();
app.use(express.json());
app.use('/api/v1/examinations', examinationRoutes);
app.use('/api/v1/marks', markRoutes);
app.use(errorHandler);

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const YEAR = '00000000-0000-0000-0000-000000000010';
const TERM = '00000000-0000-0000-0000-000000000020';
const STUDENT = '00000000-0000-0000-0000-000000000030';
const SUBJECT = '00000000-0000-0000-0000-000000000040';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
  mocks.mockPrisma.examinationSubject.findFirst.mockResolvedValue({ maxMarks: 100, subjectId: SUBJECT, examinationId: '00000000-0000-0000-0000-000000000050' });
  mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT, schoolId: SCHOOL, deletedAt: null });
  mocks.mockPrisma.examination.updateMany.mockResolvedValue({ count: 1 });
});

describe('examination routes (HTTP)', () => {
  it('lists examinations with tenant scope', async () => {
    mocks.mockPrisma.examination.findMany.mockResolvedValue([]);
    mocks.mockPrisma.examination.count.mockResolvedValue(0);
    const response = await request(app).get('/api/v1/examinations');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: [] });
    expect(mocks.mockPrisma.examination.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL }) }),
    );
  });

  it('returns 409 EXAMINATION_DUPLICATE', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: YEAR });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: TERM });
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: 'existing' });
    const response = await request(app).post('/api/v1/examinations').send({
      name: 'Mid Term', examType: 'MID_TERM', academicYearId: YEAR, termId: TERM,
      startDate: '2024-03-01', endDate: '2024-03-15',
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'EXAMINATION_DUPLICATE' });
  });
});

describe('mark routes (HTTP)', () => {
  it('returns 409 EXAM_PUBLISHED', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: '00000000-0000-0000-0000-000000000050', isPublished: true, deletedAt: null });
    mocks.mockPrisma.examination.updateMany.mockResolvedValue({ count: 0 });
    const response = await request(app).post('/api/v1/marks').send({
      examinationId: '00000000-0000-0000-0000-000000000050',
      studentId: STUDENT, subjectId: SUBJECT, marksObtained: 80, maxMarks: 100,
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'EXAM_PUBLISHED' });
  });

  it('returns 400 INVALID_MARKS', async () => {
    mocks.mockPrisma.examination.findFirst.mockResolvedValue({ id: '00000000-0000-0000-0000-000000000050', isPublished: false, deletedAt: null });
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT, schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: STUDENT });
    mocks.mockPrisma.subject.findFirst.mockResolvedValue({ id: SUBJECT });
    mocks.mockPrisma.mark.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/api/v1/marks').send({
      examinationId: '00000000-0000-0000-0000-000000000050',
      studentId: STUDENT, subjectId: SUBJECT, marksObtained: 120, maxMarks: 100,
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ success: false, code: 'INVALID_MARKS' });
  });
});