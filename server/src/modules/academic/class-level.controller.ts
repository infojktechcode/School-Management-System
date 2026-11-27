import { Request, Response, NextFunction } from 'express';
import { classLevelService } from './class-level.service.js';
import { CreateClassLevelDto, UpdateClassLevelDto, ClassLevelQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const classLevelIdSchema = z.string().uuid();

export class ClassLevelController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = ClassLevelQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        section: req.query.section,
      });

      const result = await classLevelService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Class levels retrieved',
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
      const id = classLevelIdSchema.parse(req.params.id);

      const classLevel = await classLevelService.findById(schoolId, id);

      if (!classLevel) {
        throw new AppError(404, 'Class level not found');
      }

      res.json({
        success: true,
        message: 'Class level retrieved',
        data: classLevel,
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

      const data = CreateClassLevelDto.parse(req.body);

      const classLevel = await classLevelService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Class level created',
        data: classLevel,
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
      const id = classLevelIdSchema.parse(req.params.id);

      const data = UpdateClassLevelDto.parse(req.body);

      const classLevel = await classLevelService.update(schoolId, id, data, actorId, ip);

      if (!classLevel) {
        throw new AppError(404, 'Class level not found');
      }

      res.json({
        success: true,
        message: 'Class level updated',
        data: classLevel,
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
      const id = classLevelIdSchema.parse(req.params.id);

      const deleted = await classLevelService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Class level not found');
      }

      res.json({
        success: true,
        message: 'Class level deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const classLevelController = new ClassLevelController();