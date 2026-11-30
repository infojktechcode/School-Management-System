import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    feeCategory: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    feeStructure: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    studentInvoice: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    invoiceItem: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    student: { findFirst: vi.fn() },
    studentEnrollment: { findMany: vi.fn() },
    term: { findFirst: vi.fn() },
    academicYear: { findFirst: vi.fn() },
    classLevel: { findFirst: vi.fn() },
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
        'fee_category:read', 'fee_category:create', 'fee_category:update', 'fee_category:delete',
        'fee_structure:read', 'fee_structure:create', 'fee_structure:update', 'fee_structure:delete',
        'invoice:read', 'invoice:create', 'invoice:update', 'invoice:delete', 'invoice:generate',
        'invoice_item:read', 'invoice_item:create', 'invoice_item:update', 'invoice_item:delete',
      ],
    };
    next();
  },
}));

import request from 'supertest';
import express from 'express';
import { describe, beforeEach, expect, it } from 'vitest';
import { feeCategoryRoutes } from '../src/modules/finance/fee-category.routes.js';
import { feeStructureRoutes } from '../src/modules/finance/fee-structure.routes.js';
import { invoiceRoutes } from '../src/modules/finance/invoice.routes.js';
import { invoiceItemRoutes } from '../src/modules/finance/invoice-item.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const app = express();
app.use(express.json());
app.use('/api/v1/fee-categories', feeCategoryRoutes);
app.use('/api/v1/fee-structures', feeStructureRoutes);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/invoice-items', invoiceItemRoutes);
app.use(errorHandler);

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const UUID = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(
    async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma),
  );
});

describe('finance routes (HTTP)', () => {
  it('lists fee categories with tenant scope', async () => {
    mocks.mockPrisma.feeCategory.findMany.mockResolvedValue([]);
    mocks.mockPrisma.feeCategory.count.mockResolvedValue(0);
    const response = await request(app).get('/api/v1/fee-categories');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: [] });
    expect(mocks.mockPrisma.feeCategory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL, deletedAt: null }) }),
    );
  });

  it('returns 409 FEE_CATEGORY_DUPLICATE', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue({ id: UUID(10) });
    const response = await request(app).post('/api/v1/fee-categories').send({ name: 'Tuition' });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'FEE_CATEGORY_DUPLICATE' });
  });

  it('returns 404 FEE_CATEGORY_NOT_FOUND for a foreign fee category on a structure', async () => {
    mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/api/v1/fee-structures').send({
      feeCategoryId: UUID(10),
      academicYearId: UUID(30),
      amount: 10000,
    });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: 'FEE_CATEGORY_NOT_FOUND' });
  });

  it('returns 404 STUDENT_NOT_FOUND on invoice create for a foreign student', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/api/v1/invoices').send({
      studentId: UUID(50),
      termId: UUID(31),
      totalAmount: 15000,
      dueDate: '2026-09-01',
    });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: 'STUDENT_NOT_FOUND' });
  });

  it('returns 409 INVOICE_DUPLICATE for a duplicate invoice number', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue({ id: UUID(40) });
    const response = await request(app).post('/api/v1/invoices').send({
      studentId: UUID(50),
      termId: UUID(31),
      invoiceNumber: 'INV-2026-00001',
      totalAmount: 15000,
      dueDate: '2026-09-01',
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'INVOICE_DUPLICATE' });
  });

  it('generates invoices at POST /invoices/generate', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({
      id: UUID(31),
      academicYearId: UUID(30),
      endDate: new Date('2026-12-01'),
      deletedAt: null,
    });
    mocks.mockPrisma.classLevel.findFirst.mockResolvedValue({ id: UUID(32), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.feeStructure.findMany.mockResolvedValue([]);
    mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue([]);
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([]);

    const response = await request(app).post('/api/v1/invoices/generate').send({
      academicYearId: UUID(30),
      termId: UUID(31),
      classLevelId: UUID(32),
    });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true, data: { created: 0, skipped: 0 } });
  });

  it('returns 404 for an invoice item whose invoice belongs to another school', async () => {
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/api/v1/invoice-items').send({
      invoiceId: UUID(40),
      feeCategoryId: UUID(11),
      description: 'Tuition',
      amount: 10000,
      quantity: 1,
    });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: 'INVOICE_NOT_FOUND' });
  });

  it('rejects an invalid invoice payload with 400', async () => {
    const response = await request(app).post('/api/v1/invoices').send({
      studentId: 'not-a-uuid',
      termId: UUID(31),
      totalAmount: 15000,
      dueDate: '2026-09-01',
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ success: false });
  });
});
