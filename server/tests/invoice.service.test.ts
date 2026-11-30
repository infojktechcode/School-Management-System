import { vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockPrisma = {
    studentInvoice: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    invoiceItem: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    student: { findFirst: vi.fn() },
    studentEnrollment: { findMany: vi.fn(), findFirst: vi.fn() },
    feeStructure: { findMany: vi.fn(), findFirst: vi.fn() },
    feeCategory: { findFirst: vi.fn() },
    term: { findFirst: vi.fn() },
    academicYear: { findFirst: vi.fn() },
    classLevel: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  return { mockPrisma };
});
vi.mock('../src/config/prisma.js', () => ({ prisma: mocks.mockPrisma }));

import { beforeEach, describe, expect, it } from 'vitest';
import { invoiceService } from '../src/modules/finance/invoice.service.js';
import { invoiceItemService } from '../src/modules/finance/invoice-item.service.js';

const SCHOOL = '00000000-0000-0000-0000-000000000001';
const ACTOR = '00000000-0000-0000-0000-000000000002';
const UUID = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

const invoice = {
  id: UUID(40),
  schoolId: SCHOOL,
  studentId: UUID(50),
  termId: UUID(31),
  invoiceNumber: 'INV-2026-00001',
  totalAmount: 15000,
  paidAmount: 0,
  balance: 15000,
  status: 'UNPAID',
  dueDate: new Date('2026-09-01'),
  notes: null,
  deletedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mockPrisma.$transaction.mockImplementation(
    async (cb: (tx: typeof mocks.mockPrisma) => Promise<unknown>) => cb(mocks.mockPrisma),
  );
  mocks.mockPrisma.feeCategory.findFirst.mockResolvedValue({ id: UUID(11), schoolId: SCHOOL, deletedAt: null });
  mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([]);
});

describe('InvoiceService', () => {
  it('lists invoices scoped to school', async () => {
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([invoice]);
    mocks.mockPrisma.studentInvoice.count.mockResolvedValue(1);
    const result = await invoiceService.findAll(SCHOOL, { page: 1, limit: 20 });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.studentInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ schoolId: SCHOOL, deletedAt: null }) }),
    );
  });

  it('rejects a student from another school with 404', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue(null);
    await expect(
      invoiceService.create(SCHOOL, { studentId: UUID(50), termId: UUID(31), totalAmount: 15000, dueDate: '2026-09-01' }, ACTOR),
    ).rejects.toMatchObject({ statusCode: 404, code: 'STUDENT_NOT_FOUND' });
    expect(mocks.mockPrisma.studentInvoice.create).not.toHaveBeenCalled();
  });

  it('rejects a term from another school with 404', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, status: 'ACTIVE', deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue(null);
    await expect(
      invoiceService.create(SCHOOL, { studentId: UUID(50), termId: UUID(31), totalAmount: 15000, dueDate: '2026-09-01' }, ACTOR),
    ).rejects.toMatchObject({ statusCode: 404, code: 'TERM_NOT_FOUND' });
  });

  it('rejects a duplicate live invoice number with 409', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, status: 'ACTIVE', deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(invoice);
    await expect(
      invoiceService.create(
        SCHOOL,
        { studentId: UUID(50), termId: UUID(31), invoiceNumber: 'INV-2026-00001', totalAmount: 15000, dueDate: '2026-09-01' },
        ACTOR,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVOICE_DUPLICATE' });
  });

  it('auto-generates invoiceNumber and computes balance/status on create', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, status: 'ACTIVE', deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.studentInvoice.count.mockResolvedValue(0);
    mocks.mockPrisma.studentInvoice.create.mockImplementation(async ({ data }: any) => ({ ...invoice, ...data }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await invoiceService.create(
      SCHOOL,
      { studentId: UUID(50), termId: UUID(31), totalAmount: 15000, paidAmount: 5000, dueDate: '2026-09-01' },
      ACTOR,
    );
    expect(result.invoiceNumber).toMatch(/^INV-\d{4}-\d{5}$/);
    expect(result.balance).toBe(10000);
    expect(result.status).toBe('PARTIAL');
    expect(mocks.mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ entity: 'StudentInvoice', action: 'CREATE' }) }),
    );
  });

  it('derives PAID status when paid covers the total', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, status: 'ACTIVE', deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.studentInvoice.count.mockResolvedValue(1);
    mocks.mockPrisma.studentInvoice.create.mockImplementation(async ({ data }: any) => ({ ...invoice, ...data }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await invoiceService.create(
      SCHOOL,
      { studentId: UUID(50), termId: UUID(31), totalAmount: 15000, paidAmount: 15000, dueDate: '2026-09-01' },
      ACTOR,
    );
    expect(result.balance).toBe(0);
    expect(result.status).toBe('PAID');
  });

  it('soft deletes an invoice', async () => {
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(invoice);
    mocks.mockPrisma.studentInvoice.update.mockResolvedValue({ ...invoice, deletedAt: new Date() });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});
    expect(await invoiceService.softDelete(SCHOOL, invoice.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.studentInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deletedAt: expect.any(Date) }) }),
    );
  });
});

describe('InvoiceService.generate', () => {
  const gen = { academicYearId: UUID(30), termId: UUID(31), classLevelId: UUID(32) };

  beforeEach(() => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({
      id: UUID(31),
      academicYearId: UUID(30),
      endDate: new Date('2026-12-01'),
      deletedAt: null,
    });
    mocks.mockPrisma.classLevel.findFirst.mockResolvedValue({ id: UUID(32), schoolId: SCHOOL, deletedAt: null });
  });

  it('rejects cross-school references with 404', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue(null);
    await expect(invoiceService.generate(SCHOOL, gen, ACTOR)).rejects.toMatchObject({
      statusCode: 404,
      code: 'ACADEMIC_YEAR_NOT_FOUND',
    });
  });

  it('creates one invoice per enrolled student with an item per applicable structure', async () => {
    const students = [
      { studentId: UUID(51), admissionNumber: 'ADM-001' },
      { studentId: UUID(52), admissionNumber: 'ADM-002' },
    ];
    const structures = [
      { id: UUID(61), amount: 10000, feeCategoryId: UUID(11), feeCategory: { name: 'Tuition' } },
      { id: UUID(62), amount: 5000, feeCategoryId: UUID(12), feeCategory: { name: 'Transport' } },
    ];
    mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue(students);
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([]); // no existing invoices
    mocks.mockPrisma.feeStructure.findMany.mockResolvedValue(structures);
    mocks.mockPrisma.studentInvoice.count.mockResolvedValue(0);
    mocks.mockPrisma.studentInvoice.create.mockImplementation(async ({ data }: any) => ({ id: UUID(70), deletedAt: null, paidAmount: 0, status: 'UNPAID', ...data }));
    mocks.mockPrisma.invoiceItem.create.mockImplementation(async ({ data }: any) => ({ id: UUID(80), ...data }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await invoiceService.generate(SCHOOL, gen, ACTOR);

    expect(result.created).toBe(2);
    expect(result.skipped).toBe(0);
    expect(mocks.mockPrisma.studentInvoice.create).toHaveBeenCalledTimes(2);
    expect(mocks.mockPrisma.invoiceItem.create).toHaveBeenCalledTimes(4); // 2 items x 2 students
    expect(mocks.mockPrisma.studentInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ totalAmount: 15000, balance: 15000 }) }),
    );
    expect(mocks.mockPrisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('skips students who already have a live invoice for the term', async () => {
    mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue([{ studentId: UUID(51) }]);
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([{ studentId: UUID(51), deletedAt: null }]);
    mocks.mockPrisma.feeStructure.findMany.mockResolvedValue([]);

    const result = await invoiceService.generate(SCHOOL, gen, ACTOR);

    expect(result.created).toBe(0);
    expect(result.skipped).toBe(1);
    expect(mocks.mockPrisma.studentInvoice.create).not.toHaveBeenCalled();
  });

  it('only applies structures matching the term and class level', async () => {
    mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue([{ studentId: UUID(51) }]);
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([]);
    mocks.mockPrisma.feeStructure.findMany.mockResolvedValue([]);
    await invoiceService.generate(SCHOOL, gen, ACTOR);

    expect(mocks.mockPrisma.feeStructure.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          schoolId: SCHOOL,
          academicYearId: UUID(30),
          deletedAt: null,
          OR: [
            { termId: null },
            { termId: UUID(31) },
          ],
        }),
      }),
    );
  });
});

describe('InvoiceItemService', () => {
  const item = {
    id: UUID(90),
    invoiceId: UUID(40),
    feeCategoryId: UUID(11),
    description: 'Term tuition',
    amount: 10000,
    quantity: 1,
    deletedAt: null,
  };

  it('recomputes invoice totals after creating an item', async () => {
    mocks.mockPrisma.invoiceItem.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(invoice);
    mocks.mockPrisma.invoiceItem.create.mockResolvedValue(item);
    mocks.mockPrisma.invoiceItem.findMany.mockResolvedValue([{ amount: 10000, quantity: 1, deletedAt: null }]);
    mocks.mockPrisma.studentInvoice.update.mockResolvedValue({ ...invoice, totalAmount: 10000, balance: 10000 });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    await invoiceItemService.create(
      SCHOOL,
      { invoiceId: UUID(40), feeCategoryId: UUID(11), description: 'Term tuition', amount: 10000, quantity: 1 },
      ACTOR,
    );

    expect(mocks.mockPrisma.studentInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: UUID(40) },
        data: expect.objectContaining({ totalAmount: 10000, balance: 10000, status: 'UNPAID' }),
      }),
    );
  });

  it('rejects an invoice from another school with 404', async () => {
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(null);
    await expect(
      invoiceItemService.create(
        SCHOOL,
        { invoiceId: UUID(40), feeCategoryId: UUID(11), description: 'x', amount: 100, quantity: 1 },
        ACTOR,
      ),
    ).rejects.toMatchObject({ statusCode: 404, code: 'INVOICE_NOT_FOUND' });
    expect(mocks.mockPrisma.invoiceItem.create).not.toHaveBeenCalled();
  });

  it('recomputes totals after soft-deleting an item', async () => {
    mocks.mockPrisma.invoiceItem.findFirst.mockResolvedValue(item);
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(invoice);
    mocks.mockPrisma.invoiceItem.update.mockResolvedValue({ ...item, deletedAt: new Date() });
    mocks.mockPrisma.invoiceItem.findMany.mockResolvedValue([]);
    mocks.mockPrisma.studentInvoice.update.mockResolvedValue({ ...invoice, totalAmount: 0, balance: 0 });
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    expect(await invoiceItemService.softDelete(SCHOOL, item.id, ACTOR)).toBe(true);
    expect(mocks.mockPrisma.studentInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ totalAmount: 0, balance: 0 }),
      }),
    );
  });

  it('lists items scoped via the parent invoice', async () => {
    mocks.mockPrisma.invoiceItem.findMany.mockResolvedValue([item]);
    mocks.mockPrisma.invoiceItem.count.mockResolvedValue(1);
    const result = await invoiceItemService.findAll(SCHOOL, { page: 1, limit: 20, invoiceId: UUID(40) });
    expect(result.meta.total).toBe(1);
    expect(mocks.mockPrisma.invoiceItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          invoice: expect.objectContaining({ schoolId: SCHOOL, deletedAt: null }),
        }),
      }),
    );
  });
});

describe('Final review fixes', () => {
  it('numbers auto invoices from the maximum existing suffix, not the row count', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([{ invoiceNumber: 'INV-2026-00010' }]);
    mocks.mockPrisma.studentInvoice.count.mockResolvedValue(1); // deliberately misleading
    mocks.mockPrisma.studentInvoice.create.mockImplementation(async ({ data }: any) => ({ ...invoice, ...data }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await invoiceService.create(
      SCHOOL,
      { studentId: UUID(50), termId: UUID(31), totalAmount: 1000, dueDate: '2026-09-01' },
      ACTOR,
    );
    expect(result.invoiceNumber).toBe(`INV-${new Date().getFullYear()}-00011`);
  });

  it('maps a live-row unique violation to 409 INVOICE_DUPLICATE', async () => {
    mocks.mockPrisma.student.findFirst.mockResolvedValue({ id: UUID(50), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), deletedAt: null });
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(null);
    mocks.mockPrisma.studentInvoice.count.mockResolvedValue(0);
    mocks.mockPrisma.studentInvoice.create.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));

    await expect(
      invoiceService.create(
        SCHOOL,
        { studentId: UUID(50), termId: UUID(31), invoiceNumber: 'INV-2026-00001', totalAmount: 1000, dueDate: '2026-09-01' },
        ACTOR,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVOICE_DUPLICATE' });
  });

  it('generation re-checks for an existing invoice inside the transaction', async () => {
    mocks.mockPrisma.academicYear.findFirst.mockResolvedValue({ id: UUID(30), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.term.findFirst.mockResolvedValue({ id: UUID(31), academicYearId: UUID(30), endDate: new Date('2026-12-01'), deletedAt: null });
    mocks.mockPrisma.classLevel.findFirst.mockResolvedValue({ id: UUID(32), schoolId: SCHOOL, deletedAt: null });
    mocks.mockPrisma.feeStructure.findMany.mockResolvedValue([]);
    mocks.mockPrisma.studentEnrollment.findMany.mockResolvedValue([{ studentId: UUID(51) }]);
    // The pre-transaction list is empty (race window), but the in-transaction check sees the row.
    mocks.mockPrisma.studentInvoice.findMany.mockResolvedValue([]);
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue({ id: UUID(70), deletedAt: null });

    const result = await invoiceService.generate(SCHOOL, { academicYearId: UUID(30), termId: UUID(31), classLevelId: UUID(32) }, ACTOR);
    expect(result).toEqual({ created: 0, skipped: 1 });
    expect(mocks.mockPrisma.studentInvoice.create).not.toHaveBeenCalled();
  });

  it('rejects a PAID status override that contradicts the balance', async () => {
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(invoice);
    mocks.mockPrisma.studentInvoice.update.mockImplementation(async ({ data }: any) => ({ ...invoice, ...data }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    await invoiceService.update(SCHOOL, invoice.id, { paidAmount: 0, status: 'PAID' }, ACTOR);
    expect(mocks.mockPrisma.studentInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'UNPAID' }) }),
    );
  });

  it('allows CANCELLED as a manual invoice status', async () => {
    mocks.mockPrisma.studentInvoice.findFirst.mockResolvedValue(invoice);
    mocks.mockPrisma.studentInvoice.update.mockImplementation(async ({ data }: any) => ({ ...invoice, ...data }));
    mocks.mockPrisma.auditLog.create.mockResolvedValue({});

    await invoiceService.update(SCHOOL, invoice.id, { status: 'CANCELLED' }, ACTOR);
    expect(mocks.mockPrisma.studentInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED' }) }),
    );
  });
});
