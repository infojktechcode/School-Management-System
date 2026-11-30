import { Prisma, AuditAction } from '@prisma/client';
import type { CreateInvoiceDto, UpdateInvoiceDto, InvoiceQueryDto, GenerateInvoicesDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

type InvoiceRow = {
  totalAmount: number | string;
  paidAmount: number | string;
};

function deriveStatus(totalAmount: number, paidAmount: number): 'UNPAID' | 'PARTIAL' | 'PAID' {
  if (totalAmount <= 0) return 'UNPAID';
  if (paidAmount >= totalAmount) return 'PAID';
  if (paidAmount > 0) return 'PARTIAL';
  return 'UNPAID';
}

function toNumber(value: number | string | { toString(): string }): number {
  return typeof value === 'number' ? value : Number(value.toString());
}

export class InvoiceService {
  async findAll(schoolId: string, query: InvoiceQueryDto) {
    const { page = 1, limit = 20, studentId, termId, status, search } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.StudentInvoiceWhereInput = {
      schoolId,
      deletedAt: null,
      ...(studentId && { studentId }),
      ...(termId && { termId }),
      ...(status && { status: status as never }),
      ...(search && { invoiceNumber: { contains: search.trim(), mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      prisma.studentInvoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          items: { where: { deletedAt: null } },
        },
      }),
      prisma.studentInvoice.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(schoolId: string, id: string) {
    return await prisma.studentInvoice.findFirst({
      where: { id, schoolId, deletedAt: null },
      include: {
        student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
        items: { where: { deletedAt: null }, include: { feeCategory: { select: { id: true, name: true } } } },
      },
    });
  }

  async create(schoolId: string, data: CreateInvoiceDto, actorId: string, ip?: string) {
    await this.validateReferences(schoolId, data.studentId, data.termId);

    const invoiceNumber = data.invoiceNumber?.trim() || (await this.nextInvoiceNumber(schoolId));
    if (data.invoiceNumber) {
      const dup = await prisma.studentInvoice.findFirst({
        where: { schoolId, invoiceNumber, deletedAt: null },
      });
      if (dup) this.fail(409, 'INVOICE_DUPLICATE', 'Invoice number already exists in this school');
    }

    const totalAmount = data.totalAmount;
    const paidAmount = data.paidAmount ?? 0;
    // Only CANCELLED is a manual override; derived statuses must agree with
    // the balance.
    const status = data.status === 'CANCELLED'
      ? 'CANCELLED'
      : deriveStatus(totalAmount, paidAmount);

    try {
      return await prisma.$transaction(async (tx) => {
        const invoice = await tx.studentInvoice.create({
          data: {
            schoolId,
            studentId: data.studentId,
            termId: data.termId,
            invoiceNumber,
            totalAmount,
            paidAmount,
            balance: totalAmount - paidAmount,
            status,
            dueDate: new Date(data.dueDate),
            notes: data.notes ?? null,
          },
        });
        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: 'CREATE',
          entity: 'StudentInvoice',
          entityId: invoice.id,
          after: invoice,
          ipAddress: ip,
        });
        return invoice;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        this.fail(409, 'INVOICE_DUPLICATE', 'Invoice number already exists in this school');
      }
      throw error;
    }
  }

  async update(schoolId: string, id: string, data: UpdateInvoiceDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.studentInvoice.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return null;

      if (data.studentId || data.termId) {
        await this.validateReferences(schoolId, data.studentId ?? before.studentId, data.termId ?? before.termId);
      }

      const updateData: Prisma.StudentInvoiceUpdateInput = {};
      if (data.invoiceNumber !== undefined) {
        const invoiceNumber = data.invoiceNumber.trim();
        const dup = await tx.studentInvoice.findFirst({
          where: { schoolId, invoiceNumber, deletedAt: null, NOT: { id } },
        });
        if (dup) this.fail(409, 'INVOICE_DUPLICATE', 'Invoice number already exists in this school');
        updateData.invoiceNumber = invoiceNumber;
      }
      if (data.studentId !== undefined) updateData.student = { connect: { id: data.studentId } };
      if (data.termId !== undefined) updateData.term = { connect: { id: data.termId } };
      if (data.dueDate !== undefined) updateData.dueDate = new Date(data.dueDate);
      if (data.notes !== undefined) updateData.notes = data.notes ?? null;

      const totalAmount = data.totalAmount ?? toNumber(before.totalAmount);
      const paidAmount = data.paidAmount ?? toNumber(before.paidAmount);
      if (data.totalAmount !== undefined || data.paidAmount !== undefined) {
        updateData.totalAmount = totalAmount;
        updateData.paidAmount = paidAmount;
        updateData.balance = totalAmount - paidAmount;
      }
      // Status is derived from amounts unless explicitly overridden (CANCELLED
      // is the manual case the spec calls out).
      if (data.status === 'CANCELLED') {
        updateData.status = 'CANCELLED' as never;
      } else if (data.totalAmount !== undefined || data.paidAmount !== undefined) {
        updateData.status = deriveStatus(totalAmount, paidAmount);
      }

      const invoice = await tx.studentInvoice.update({ where: { id }, data: updateData });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'StudentInvoice',
        entityId: id,
        before,
        after: invoice,
        ipAddress: ip,
      });
      return invoice;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.studentInvoice.findFirst({ where: { id, schoolId, deletedAt: null } });
      if (!before) return false;
      await tx.studentInvoice.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'StudentInvoice',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  /**
   * Generate invoices for every enrolled student in a class level for a term,
   * from the fee structures applicable to that academic year/term/class level.
   * Students who already have a live invoice for the term are skipped.
   */
  async generate(
    schoolId: string,
    input: GenerateInvoicesDto,
    actorId: string,
    ip?: string,
  ): Promise<{ created: number; skipped: number }> {
    const academicYear = await prisma.academicYear.findFirst({
      where: { id: input.academicYearId, schoolId, deletedAt: null },
    });
    if (!academicYear) this.fail(404, 'ACADEMIC_YEAR_NOT_FOUND', 'Academic year not found');

    // Term has no schoolId; scoped via the same-school academic year above.
    const term = await prisma.term.findFirst({
      where: { id: input.termId, academicYearId: input.academicYearId, deletedAt: null },
    });
    if (!term) this.fail(404, 'TERM_NOT_FOUND', 'Term not found in this academic year');

    const classLevel = await prisma.classLevel.findFirst({
      where: { id: input.classLevelId, schoolId, deletedAt: null },
    });
    if (!classLevel) this.fail(404, 'CLASS_LEVEL_NOT_FOUND', 'Class level not found');

    const structures = await prisma.feeStructure.findMany({
      where: {
        schoolId,
        academicYearId: input.academicYearId,
        deletedAt: null,
        OR: [{ termId: null }, { termId: input.termId }],
        AND: [{ OR: [{ classLevelId: null }, { classLevelId: input.classLevelId }] }],
        feeCategory: { isMandatory: true, deletedAt: null },
      },
      include: { feeCategory: { select: { id: true, name: true } } },
    });

    const totalAmount = structures.reduce(
      (sum, structure) => sum + toNumber(structure.amount),
      0,
    );

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        schoolId,
        academicYearId: input.academicYearId,
        classLevelId: input.classLevelId,
        termId: input.termId,
        status: 'ENROLLED',
      },
      select: { studentId: true },
    });

    const existing = await prisma.studentInvoice.findMany({
      where: { schoolId, termId: input.termId, deletedAt: null },
      select: { studentId: true },
    });
    const alreadyInvoiced = new Set(existing.map((row) => row.studentId));

    const dueDate = term.endDate;
    let created = 0;
    let skipped = 0;

    if (enrollments.length === 0) return { created: 0, skipped: 0 };

    try {
      await prisma.$transaction(async (tx) => {
        const year = dueDate.getFullYear();
        const prefix = `INV-${year}-`;
        const numberRows = await tx.studentInvoice.findMany({
          where: { schoolId, invoiceNumber: { startsWith: prefix } },
          select: { invoiceNumber: true },
        });
        let sequence = Number(this.formatNextNumber(numberRows, year).split('-').at(-1));

        for (const enrollment of enrollments) {
          if (alreadyInvoiced.has(enrollment.studentId)) {
            skipped += 1;
            continue;
          }
          // Re-check inside the transaction: two concurrent generate calls
          // could both pass the pre-transaction list above.
          const live = await tx.studentInvoice.findFirst({
            where: {
              schoolId,
              studentId: enrollment.studentId,
              termId: input.termId,
              deletedAt: null,
            },
          });
          if (live) {
            skipped += 1;
            continue;
          }
          if (structures.length === 0) continue;

          sequence += 1;
          const invoiceNumber = `${prefix}${String(sequence).padStart(5, '0')}`;
        const invoice = await tx.studentInvoice.create({
          data: {
            schoolId,
            studentId: enrollment.studentId,
            termId: input.termId,
            invoiceNumber,
            totalAmount,
            paidAmount: 0,
            balance: totalAmount,
            status: deriveStatus(totalAmount, 0),
            dueDate,
            notes: null,
          },
        });
        created += 1;

        for (const structure of structures) {
          await tx.invoiceItem.create({
            data: {
              invoiceId: invoice.id,
              feeCategoryId: structure.feeCategoryId,
              description: structure.feeCategory.name,
              amount: structure.amount,
              quantity: 1,
            },
          });
        }

        await this.writeAuditLog(tx, {
          schoolId,
          userId: actorId,
          action: 'CREATE',
          entity: 'StudentInvoice',
          entityId: invoice.id,
          after: invoice,
          ipAddress: ip,
        });
        }
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        this.fail(409, 'INVOICE_DUPLICATE', 'Invoice number already exists in this school');
      }
      throw error;
    }

    return { created, skipped };
  }

  private async validateReferences(schoolId: string, studentId: string, termId: string): Promise<void> {
    const student = await prisma.student.findFirst({
      where: { id: studentId, schoolId, deletedAt: null },
    });
    if (!student) this.fail(404, 'STUDENT_NOT_FOUND', 'Student not found');

    const term = await prisma.term.findFirst({ where: { id: termId, deletedAt: null } });
    if (!term) this.fail(404, 'TERM_NOT_FOUND', 'Term not found');
    // Term is tenant-scoped through its academic year.
    const academicYear = await prisma.academicYear.findFirst({
      where: { id: term.academicYearId, schoolId, deletedAt: null },
    });
    if (!academicYear) this.fail(404, 'TERM_NOT_FOUND', 'Term not found');
  }

  private async nextInvoiceNumber(schoolId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const rows = await prisma.studentInvoice.findMany({
      where: { schoolId, invoiceNumber: { startsWith: prefix } },
      select: { invoiceNumber: true },
    });
    return this.formatNextNumber(rows, year);
  }

  /** Next suffix = max existing numeric suffix + 1 (row count is not safe). */
  private formatNextNumber(
    rows: Array<{ invoiceNumber: string }>,
    year: number,
  ): string {
    const max = rows.reduce((highest, row) => {
      if (typeof row.invoiceNumber !== 'string') return highest;
      const suffix = Number(row.invoiceNumber.split('-').at(-1));
      return Number.isInteger(suffix) && suffix > highest ? suffix : highest;
    }, 0);
    return `INV-${year}-${String(max + 1).padStart(5, '0')}`;
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: string }).code === 'P2002'
    );
  }

  private fail(statusCode: number, code: string, message: string): never {
    const err = new Error(message) as Error & { statusCode: number; code: string };
    err.statusCode = statusCode;
    err.code = code;
    throw err;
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
    },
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

export const invoiceService = new InvoiceService();
