import { Request, Response, NextFunction } from 'express';
import { academicYearService } from './academic-year.service.js';
import { CreateAcademicYearDto, UpdateAcademicYearDto, AcademicYearQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const academicYearIdSchema = z.string().uuid();

export class AcademicYearController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = AcademicYearQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        isCurrent: req.query.isCurrent,
      });

      const result = await academicYearService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Academic years retrieved',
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
      const id = academicYearIdSchema.parse(req.params.id);

      const academicYear = await academicYearService.findById(schoolId, id);

      if (!academicYear) {
        throw new AppError(404, 'Academic year not found');
      }

      res.json({
        success: true,
        message: 'Academic year retrieved',
        data: academicYear,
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

      const data = CreateAcademicYearDto.parse(req.body);

      const academicYear = await academicYearService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Academic year created',
        data: academicYear,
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
      const id = academicYearIdSchema.parse(req.params.id);

      const data = UpdateAcademicYearDto.parse(req.body);

      const academicYear = await academicYearService.update(schoolId, id, data, actorId, ip);

      if (!academicYear) {
        throw new AppError(404, 'Academic year not found');
      }

      res.json({
        success: true,
        message: 'Academic year updated',
        data: academicYear,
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
      const id = academicYearIdSchema.parse(req.params.id);

      const deleted = await academicYearService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Academic year not found');
      }

      res.json({
        success: true,
        message: 'Academic year deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }

  async setCurrent(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const id = academicYearIdSchema.parse(req.params.id);

      const academicYear = await academicYearService.setCurrent(schoolId, id, actorId, ip);

      if (!academicYear) {
        throw new AppError(404, 'Academic year not found');
      }

      res.json({
        success: true,
        message: 'Academic year set as current',
        data: academicYear,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const academicYearController = new AcademicYearController();