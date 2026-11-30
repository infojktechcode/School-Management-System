import { Request, Response, NextFunction } from 'express';
import { feeStructureService } from './fee-structure.service.js';
import { CreateFeeStructureDto, UpdateFeeStructureDto, FeeStructureQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class FeeStructureController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = FeeStructureQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        academicYearId: req.query.academicYearId,
        termId: req.query.termId,
        classLevelId: req.query.classLevelId,
        feeCategoryId: req.query.feeCategoryId,
      });
      const result = await feeStructureService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Fee structures retrieved', data: result.data, meta: result.meta });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const structure = await feeStructureService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!structure) throw new AppError(404, 'Fee structure not found');
      res.json({ success: true, message: 'Fee structure retrieved', data: structure });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateFeeStructureDto.parse(req.body);
      const structure = await feeStructureService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Fee structure created', data: structure });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateFeeStructureDto.parse(req.body);
      const structure = await feeStructureService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!structure) throw new AppError(404, 'Fee structure not found');
      res.json({ success: true, message: 'Fee structure updated', data: structure });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await feeStructureService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Fee structure not found');
      res.json({ success: true, message: 'Fee structure deleted', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const feeStructureController = new FeeStructureController();
