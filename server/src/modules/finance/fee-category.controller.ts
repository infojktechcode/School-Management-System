import { Request, Response, NextFunction } from 'express';
import { feeCategoryService } from './fee-category.service.js';
import { CreateFeeCategoryDto, UpdateFeeCategoryDto, FeeCategoryQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class FeeCategoryController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = FeeCategoryQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        isMandatory: req.query.isMandatory,
      });
      const result = await feeCategoryService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Fee categories retrieved', data: result.data, meta: result.meta });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const category = await feeCategoryService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!category) throw new AppError(404, 'Fee category not found');
      res.json({ success: true, message: 'Fee category retrieved', data: category });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateFeeCategoryDto.parse(req.body);
      const category = await feeCategoryService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Fee category created', data: category });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateFeeCategoryDto.parse(req.body);
      const category = await feeCategoryService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!category) throw new AppError(404, 'Fee category not found');
      res.json({ success: true, message: 'Fee category updated', data: category });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await feeCategoryService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Fee category not found');
      res.json({ success: true, message: 'Fee category deleted', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const feeCategoryController = new FeeCategoryController();
