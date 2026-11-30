import { Request, Response, NextFunction } from 'express';
import { gradingSystemService } from './grading-system.service.js';
import { CreateGradingSystemDto, UpdateGradingSystemDto, GradingSystemQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class GradingSystemController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = GradingSystemQueryDto.parse({
        page: req.query.page, limit: req.query.limit,
        search: req.query.search, isCbc: req.query.isCbc,
      });
      const result = await gradingSystemService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Grading systems retrieved', data: result.data, meta: result.meta });
    } catch (error) { next(error); }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const system = await gradingSystemService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!system) throw new AppError(404, 'Grading system not found');
      res.json({ success: true, message: 'Grading system retrieved', data: system });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateGradingSystemDto.parse(req.body);
      const system = await gradingSystemService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Grading system created', data: system });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateGradingSystemDto.parse(req.body);
      const system = await gradingSystemService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!system) throw new AppError(404, 'Grading system not found');
      res.json({ success: true, message: 'Grading system updated', data: system });
    } catch (error) { next(error); }
  }

  async setDefault(req: Request, res: Response, next: NextFunction) {
    try {
      const system = await gradingSystemService.setDefault(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!system) throw new AppError(404, 'Grading system not found');
      res.json({ success: true, message: 'Default grading system set', data: system });
    } catch (error) { next(error); }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await gradingSystemService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Grading system not found');
      res.json({ success: true, message: 'Grading system deleted', data: null });
    } catch (error) { next(error); }
  }
}

export const gradingSystemController = new GradingSystemController();