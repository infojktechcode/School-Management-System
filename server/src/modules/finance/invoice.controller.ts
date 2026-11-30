import { Request, Response, NextFunction } from 'express';
import { invoiceService } from './invoice.service.js';
import {
  CreateInvoiceDto,
  UpdateInvoiceDto,
  InvoiceQueryDto,
  GenerateInvoicesDto,
} from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class InvoiceController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = InvoiceQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        studentId: req.query.studentId,
        termId: req.query.termId,
        status: req.query.status,
        search: req.query.search,
      });
      const result = await invoiceService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Invoices retrieved', data: result.data, meta: result.meta });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const invoice = await invoiceService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!invoice) throw new AppError(404, 'Invoice not found');
      res.json({ success: true, message: 'Invoice retrieved', data: invoice });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateInvoiceDto.parse(req.body);
      const invoice = await invoiceService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Invoice created', data: invoice });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateInvoiceDto.parse(req.body);
      const invoice = await invoiceService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!invoice) throw new AppError(404, 'Invoice not found');
      res.json({ success: true, message: 'Invoice updated', data: invoice });
    } catch (error) {
      next(error);
    }
  }

  async generate(req: Request, res: Response, next: NextFunction) {
    try {
      const data = GenerateInvoicesDto.parse(req.body);
      const result = await invoiceService.generate(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Invoices generated', data: result });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await invoiceService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Invoice not found');
      res.json({ success: true, message: 'Invoice deleted', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const invoiceController = new InvoiceController();
