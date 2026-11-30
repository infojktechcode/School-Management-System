import { Request, Response, NextFunction } from 'express';
import { invoiceItemService } from './invoice-item.service.js';
import { CreateInvoiceItemDto, UpdateInvoiceItemDto, InvoiceItemQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class InvoiceItemController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = InvoiceItemQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        invoiceId: req.query.invoiceId,
        feeCategoryId: req.query.feeCategoryId,
      });
      const result = await invoiceItemService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Invoice items retrieved', data: result.data, meta: result.meta });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateInvoiceItemDto.parse(req.body);
      const item = await invoiceItemService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Invoice item created', data: item });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateInvoiceItemDto.parse(req.body);
      const item = await invoiceItemService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!item) throw new AppError(404, 'Invoice item not found');
      res.json({ success: true, message: 'Invoice item updated', data: item });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await invoiceItemService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Invoice item not found');
      res.json({ success: true, message: 'Invoice item deleted', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const invoiceItemController = new InvoiceItemController();
