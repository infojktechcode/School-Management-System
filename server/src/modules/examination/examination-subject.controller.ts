import { Request, Response, NextFunction } from 'express';
import { examinationSubjectService } from './examination-subject.service.js';
import {
  CreateExaminationSubjectDto,
  UpdateExaminationSubjectDto,
  ExaminationSubjectQueryDto,
} from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class ExaminationSubjectController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = ExaminationSubjectQueryDto.parse({
        page: req.query.page, limit: req.query.limit,
        examinationId: req.query.examinationId, subjectId: req.query.subjectId,
      });
      const result = await examinationSubjectService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Examination subjects retrieved', data: result.data, meta: result.meta });
    } catch (error) { next(error); }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const record = await examinationSubjectService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!record) throw new AppError(404, 'Examination subject not found');
      res.json({ success: true, message: 'Examination subject retrieved', data: record });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateExaminationSubjectDto.parse(req.body);
      const record = await examinationSubjectService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Examination subject created', data: record });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateExaminationSubjectDto.parse(req.body);
      const record = await examinationSubjectService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!record) throw new AppError(404, 'Examination subject not found');
      res.json({ success: true, message: 'Examination subject updated', data: record });
    } catch (error) { next(error); }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await examinationSubjectService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Examination subject not found');
      res.json({ success: true, message: 'Examination subject deleted', data: null });
    } catch (error) { next(error); }
  }
}

export const examinationSubjectController = new ExaminationSubjectController();