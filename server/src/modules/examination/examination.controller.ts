import { Request, Response, NextFunction } from 'express';
import { examinationService } from './examination.service.js';
import { CreateExaminationDto, UpdateExaminationDto, ExaminationQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class ExaminationController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = ExaminationQueryDto.parse({
        page: req.query.page, limit: req.query.limit, search: req.query.search,
        academicYearId: req.query.academicYearId, termId: req.query.termId,
        examType: req.query.examType, isPublished: req.query.isPublished,
      });
      const result = await examinationService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Examinations retrieved', data: result.data, meta: result.meta });
    } catch (error) { next(error); }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const exam = await examinationService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!exam) throw new AppError(404, 'Examination not found');
      res.json({ success: true, message: 'Examination retrieved', data: exam });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateExaminationDto.parse(req.body);
      const exam = await examinationService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Examination created', data: exam });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateExaminationDto.parse(req.body);
      const exam = await examinationService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!exam) throw new AppError(404, 'Examination not found');
      res.json({ success: true, message: 'Examination updated', data: exam });
    } catch (error) { next(error); }
  }

  async setPublished(req: Request, res: Response, next: NextFunction) {
    try {
      const isPublished = z.boolean().parse(req.body.isPublished);
      const exam = await examinationService.setPublished(
        req.schoolId!, idSchema.parse(req.params.id), isPublished, req.user!.id, req.ip,
      );
      if (!exam) throw new AppError(404, 'Examination not found');
      res.json({ success: true, message: 'Examination publish state updated', data: exam });
    } catch (error) { next(error); }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await examinationService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Examination not found');
      res.json({ success: true, message: 'Examination deleted', data: null });
    } catch (error) { next(error); }
  }
}

export const examinationController = new ExaminationController();