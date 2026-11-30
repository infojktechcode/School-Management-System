import { Request, Response, NextFunction } from 'express';
import { reportCardService } from './report-card.service.js';
import {
  CreateReportCardDto,
  UpdateReportCardDto,
  ReportCardQueryDto,
  GenerateReportCardsDto,
  PublishReportCardDto,
} from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class ReportCardController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = ReportCardQueryDto.parse({
        page: req.query.page, limit: req.query.limit,
        studentId: req.query.studentId, termId: req.query.termId, classLevelId: req.query.classLevelId,
      });
      const result = await reportCardService.findAll(req.schoolId!, query);
      res.json({ success: true, message: 'Report cards retrieved', data: result.data, meta: result.meta });
    } catch (error) { next(error); }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const card = await reportCardService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!card) throw new AppError(404, 'Report card not found');
      res.json({ success: true, message: 'Report card retrieved', data: card });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateReportCardDto.parse(req.body);
      const card = await reportCardService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Report card created', data: card });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateReportCardDto.parse(req.body);
      const card = await reportCardService.update(req.schoolId!, idSchema.parse(req.params.id), data, req.user!.id, req.ip);
      if (!card) throw new AppError(404, 'Report card not found');
      res.json({ success: true, message: 'Report card updated', data: card });
    } catch (error) { next(error); }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await reportCardService.softDelete(req.schoolId!, idSchema.parse(req.params.id), req.user!.id, req.ip);
      if (!deleted) throw new AppError(404, 'Report card not found');
      res.json({ success: true, message: 'Report card deleted', data: null });
    } catch (error) { next(error); }
  }

  async generate(req: Request, res: Response, next: NextFunction) {
    try {
      const data = GenerateReportCardsDto.parse(req.body);
      const cards = await reportCardService.generate(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: `${cards.length} report cards generated`, data: cards });
    } catch (error) { next(error); }
  }

  async publish(req: Request, res: Response, next: NextFunction) {
    try {
      const data = PublishReportCardDto.parse(req.body ?? {});
      const card = await reportCardService.publish(
        req.schoolId!,
        idSchema.parse(req.params.id),
        data.publishedAt ? new Date(data.publishedAt) : undefined,
        req.user!.id,
        req.ip,
      );
      if (!card) throw new AppError(404, 'Report card not found');
      res.json({ success: true, message: 'Report card published', data: card });
    } catch (error) { next(error); }
  }
}

export const reportCardController = new ReportCardController();