import { Request, Response, NextFunction } from 'express';
import { markService } from './mark.service.js';
import { CreateMarkDto, BulkMarkDto, UpdateMarkDto, MarkQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class MarkController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = MarkQueryDto.parse({
        page: req.query.page, limit: req.query.limit,
        examinationId: req.query.examinationId, subjectId: req.query.subjectId,
        studentId: req.query.studentId,
      });
      const result = await markService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Marks retrieved', data: result.data, meta: result.meta });
    } catch (error) { next(error); }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const mark = await markService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!mark) throw new AppError(404, 'Mark not found');
      res.json({ success: true, message: 'Mark retrieved', data: mark });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateMarkDto.parse(req.body);
      const mark = await markService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Mark recorded', data: mark });
    } catch (error) { next(error); }
  }

  async createBulk(req: Request, res: Response, next: NextFunction) {
    try {
      const data = BulkMarkDto.parse(req.body);
      const marks = await markService.createBulk(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: `${marks.length} marks recorded`, data: marks });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateMarkDto.parse(req.body);
      const mark = await markService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!mark) throw new AppError(404, 'Mark not found');
      res.json({ success: true, message: 'Mark updated', data: mark });
    } catch (error) { next(error); }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await markService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Mark not found');
      res.json({ success: true, message: 'Mark deleted', data: null });
    } catch (error) { next(error); }
  }
}

export const markController = new MarkController();