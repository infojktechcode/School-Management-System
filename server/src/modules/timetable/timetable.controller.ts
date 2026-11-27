import { Request, Response, NextFunction } from 'express';
import { timetableService } from './timetable.service.js';
import { CreateTimetableDto, UpdateTimetableDto, TimetableQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const timetableIdSchema = z.string().uuid();

export class TimetableController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = TimetableQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        academicYearId: req.query.academicYearId,
        termId: req.query.termId,
        classLevelId: req.query.classLevelId,
        streamId: req.query.streamId,
      });

      const result = await timetableService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Timetables retrieved',
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const id = timetableIdSchema.parse(req.params.id);

      const timetable = await timetableService.findById(schoolId, id);

      if (!timetable) {
        throw new AppError(404, 'Timetable not found');
      }

      res.json({
        success: true,
        message: 'Timetable retrieved',
        data: timetable,
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;

      const data = CreateTimetableDto.parse(req.body);

      const timetable = await timetableService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Timetable created',
        data: timetable,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const id = timetableIdSchema.parse(req.params.id);

      const data = UpdateTimetableDto.parse(req.body);

      const timetable = await timetableService.update(schoolId, id, data, actorId, ip);

      if (!timetable) {
        throw new AppError(404, 'Timetable not found');
      }

      res.json({
        success: true,
        message: 'Timetable updated',
        data: timetable,
      });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const id = timetableIdSchema.parse(req.params.id);

      const deleted = await timetableService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Timetable not found');
      }

      res.json({
        success: true,
        message: 'Timetable deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const timetableController = new TimetableController();