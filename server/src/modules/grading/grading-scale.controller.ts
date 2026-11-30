import { Request, Response, NextFunction } from 'express';
import { gradingScaleService } from './grading-scale.service.js';
import { CreateGradingScaleDto, UpdateGradingScaleDto, GradingScaleQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class GradingScaleController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = GradingScaleQueryDto.parse({
        page: req.query.page, limit: req.query.limit, gradingSystemId: req.query.gradingSystemId,
      });
      const result = await gradingScaleService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Grading scales retrieved', data: result.data, meta: result.meta });
    } catch (error) { next(error); }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const scale = await gradingScaleService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!scale) throw new AppError(404, 'Grading scale not found');
      res.json({ success: true, message: 'Grading scale retrieved', data: scale });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateGradingScaleDto.parse(req.body);
      const scale = await gradingScaleService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Grading scale created', data: scale });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateGradingScaleDto.parse(req.body);
      const scale = await gradingScaleService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!scale) throw new AppError(404, 'Grading scale not found');
      res.json({ success: true, message: 'Grading scale updated', data: scale });
    } catch (error) { next(error); }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await gradingScaleService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Grading scale not found');
      res.json({ success: true, message: 'Grading scale deleted', data: null });
    } catch (error) { next(error); }
  }
}

export const gradingScaleController = new GradingScaleController();