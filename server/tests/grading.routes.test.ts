import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    gradingSystem: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    gradingScale: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    reportCard: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    student: { findFirst: vi.fn(), findMany: vi.fn() },
    term: { findFirst: vi.fn() },
    mark: { findMany: vi.fn() },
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
        'grading_system:read', 'grading_system:create', 'grading_system:update', 'grading_system:delete',
        'grading_scale:read', 'grading_scale:create',
        'report_card:read', 'report_card:create', 'report_card:update', 'report_card:generate', 'report_card:publish',
      ],
    };
    next();
  },
}));

import request from 'supertest';
import express from 'express';
import { describe, beforeEach, expect, it } from 'vitest';
import { gradingSystemRoutes } from '../src/modules/grading/grading-system.routes.js';
import { gradingScaleRoutes } from '../src/modules/grading/grading-scale.routes.js';
import { reportCardRoutes } from '../src/modules/grading/report-card.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const app = express();
app.use(express.json());
app.use('/api/v1/grading-systems', gradingSystemRoutes);
app.use('/api/v1/grading-scales', gradingScaleRoutes);
app.use('/api/v1/report-cards', reportCardRoutes);
app.use(errorHandler);

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const SYSTEM = '00000000-0000-0000-0000-000000000010';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma));
});

describe('grading routes (HTTP)', () => {
  it('lists grading systems with tenant scope', async () => {
    mocks.mockPrisma.gradingSystem.findMany.mockResolvedValue([]);
    mocks.mockPrisma.gradingSystem.count.mockResolvedValue(0);
    const response = await request(app).get('/api/v1/grading-systems');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: [] });
    expect(mocks.mockPrisma.gradingSystem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL }) }),
    );
  });

  it('returns 409 GRADING_SYSTEM_DUPLICATE', async () => {
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue({ id: SYSTEM });
    const response = await request(app).post('/api/v1/grading-systems').send({ name: 'KCSE' });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'GRADING_SYSTEM_DUPLICATE' });
  });

  it('returns 409 GRADING_SCALE_OVERLAP', async () => {
    mocks.mockPrisma.gradingSystem.findFirst.mockResolvedValue({ id: SYSTEM, schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.gradingScale.findFirst.mockResolvedValue({ id: 'existing', minMarks: 80, maxMarks: 100 });
    const response = await request(app).post('/api/v1/grading-scales').send({
      gradingSystemId: SYSTEM, gradeName: 'A-', minMarks: 78, maxMarks: 85, points: 11,
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'GRADING_SCALE_OVERLAP' });
  });

  it('returns 404 TERM_NOT_FOUND on report card generation for a foreign term', async () => {
    mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/api/v1/report-cards/generate').send({
      termId: '00000000-0000-0000-0000-000000000020',
    });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: 'TERM_NOT_FOUND' });
  });
});