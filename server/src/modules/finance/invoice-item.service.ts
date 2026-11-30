import { Prisma, AuditAction } from '@prisma/client';
import type { CreateInvoiceItemDto, UpdateInvoiceItemDto, InvoiceItemQueryDto } from '@school-mgmt/shared';
import { prisma } from '../../config/prisma.js';

function deriveStatus(totalAmount: number, paidAmount: number): 'UNPAID' | 'PARTIAL' | 'PAID' {
  if (totalAmount <= 0) return 'UNPAID';
  if (paidAmount >= totalAmount) return 'PAID';
  if (paidAmount > 0) return 'PARTIAL';
  return 'UNPAID';
}

function toNumber(value: number | string | { toString(): string }): number {
  return typeof value === 'number' ? value : Number(value.toString());
}

export class InvoiceItemService {
  async findAll(schoolId: string, query: InvoiceItemQueryDto) {
    const { page = 1, limit = 20, invoiceId, feeCategoryId } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.InvoiceItemWhereInput = {
      deletedAt: null,
      // InvoiceItem has no schoolId; tenant scope flows through the invoice.
      invoice: { schoolId, deletedAt: null },
      ...(invoiceId && { invoiceId }),
      ...(feeCategoryId && { feeCategoryId }),
    };
    const [data, total] = await Promise.all([
      prisma.invoiceItem.findMany({ where, skip, take: limit, orderBy: { createdAt: 'asc' } }),
      prisma.invoiceItem.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(schoolId: string, data: CreateInvoiceItemDto, actorId: string, ip?: string) {
    const invoice = await prisma.studentInvoice.findFirst({
      where: { id: data.invoiceId, schoolId, deletedAt: null },
    });
    if (!invoice) this.fail(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    await this.validateCategory(schoolId, data.feeCategoryId);

    return await prisma.$transaction(async (tx) => {
      const item = await tx.invoiceItem.create({
        data: {
          invoiceId: data.invoiceId,
          feeCategoryId: data.feeCategoryId,
          description: data.description.trim(),
          amount: data.amount,
          quantity: data.quantity ?? 1,
        },
      });
      await this.recomputeInvoice(tx, data.invoiceId);
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'CREATE',
        entity: 'InvoiceItem',
        entityId: item.id,
        after: item,
        ipAddress: ip,
      });
      return item;
    });
  }

  async update(schoolId: string, id: string, data: UpdateInvoiceItemDto, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.invoiceItem.findFirst({
        where: { id, deletedAt: null, invoice: { schoolId, deletedAt: null } },
      });
      if (!before) return null;

      const updateData: Prisma.InvoiceItemUpdateInput = {};
      if (data.description !== undefined) updateData.description = data.description.trim();
      if (data.amount !== undefined) updateData.amount = data.amount;
      if (data.quantity !== undefined) updateData.quantity = data.quantity;
      if (data.feeCategoryId !== undefined) {
        await this.validateCategory(schoolId, data.feeCategoryId);
        updateData.feeCategory = { connect: { id: data.feeCategoryId } };
      }

      const item = await tx.invoiceItem.update({ where: { id }, data: updateData });
      await this.recomputeInvoice(tx, before.invoiceId);
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'UPDATE',
        entity: 'InvoiceItem',
        entityId: id,
        before,
        after: item,
        ipAddress: ip,
      });
      return item;
    });
  }

  async softDelete(schoolId: string, id: string, actorId: string, ip?: string) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.invoiceItem.findFirst({
        where: { id, deletedAt: null, invoice: { schoolId, deletedAt: null } },
      });
      if (!before) return false;
      await tx.invoiceItem.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.recomputeInvoice(tx, before.invoiceId);
      await this.writeAuditLog(tx, {
        schoolId,
        userId: actorId,
        action: 'DELETE',
        entity: 'InvoiceItem',
        entityId: id,
        before,
        ipAddress: ip,
      });
      return true;
    });
  }

  /** Recompute the parent invoice's total/balance/status after item changes. */
  private async recomputeInvoice(tx: any, invoiceId: string): Promise<void> {
    const invoice = await tx.studentInvoice.findFirst({ where: { id: invoiceId, deletedAt: null } });
    if (!invoice) return;

    const items = await tx.invoiceItem.findMany({
      where: { invoiceId, deletedAt: null },
      select: { amount: true, quantity: true },
    });
    const totalAmount = items.reduce(
      (sum: number, item: { amount: number | string; quantity: number }) =>
        sum + toNumber(item.amount) * item.quantity,
      0,
    );
    const paidAmount = toNumber(invoice.paidAmount);
    await tx.studentInvoice.update({
      where: { id: invoiceId },
      data: {
        totalAmount,
        balance: totalAmount - paidAmount,
        // CANCELLED is a manual override; item changes must not silently
        // reactivate a cancelled invoice.
        status: invoice.status === 'CANCELLED'
          ? 'CANCELLED'
          : deriveStatus(totalAmount, paidAmount),
      },
    });
  }

  private async validateCategory(schoolId: string, feeCategoryId: string): Promise<void> {
    const category = await prisma.feeCategory.findFirst({
      where: { id: feeCategoryId, schoolId, deletedAt: null },
    });
    if (!category) this.fail(404, 'FEE_CATEGORY_NOT_FOUND', 'Fee category not found');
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

export const invoiceItemService = new InvoiceItemService();
