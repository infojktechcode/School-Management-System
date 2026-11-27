import { Request, Response, NextFunction } from 'express';
import { timetableEntryService } from './timetable-entry.service.js';
import { CreateTimetableEntryDto, UpdateTimetableEntryDto, TimetableEntryQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const timetableEntryIdSchema = z.string().uuid();

export class TimetableEntryController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = TimetableEntryQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        timetableId: req.query.timetableId,
        dayOfWeek: req.query.dayOfWeek,
        subjectId: req.query.subjectId,
        teacherId: req.query.teacherId,
      });

      const result = await timetableEntryService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Timetable entries retrieved',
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
      const id = timetableEntryIdSchema.parse(req.params.id);

      const entry = await timetableEntryService.findById(schoolId, id);

      if (!entry) {
        throw new AppError(404, 'Timetable entry not found');
      }

      res.json({
        success: true,
        message: 'Timetable entry retrieved',
        data: entry,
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

      const data = CreateTimetableEntryDto.parse(req.body);

      const entry = await timetableEntryService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Timetable entry created',
        data: entry,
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
      const id = timetableEntryIdSchema.parse(req.params.id);

      const data = UpdateTimetableEntryDto.parse(req.body);

      const entry = await timetableEntryService.update(schoolId, id, data, actorId, ip);

      if (!entry) {
        throw new AppError(404, 'Timetable entry not found');
      }

      res.json({
        success: true,
        message: 'Timetable entry updated',
        data: entry,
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
      const id = timetableEntryIdSchema.parse(req.params.id);

      const deleted = await timetableEntryService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Timetable entry not found');
      }

      res.json({
        success: true,
        message: 'Timetable entry deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const timetableEntryController = new TimetableEntryController();