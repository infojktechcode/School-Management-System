import { Request, Response, NextFunction } from 'express';
import { termService } from './term.service.js';
import { CreateTermDto, UpdateTermDto, TermQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const termIdSchema = z.string().uuid();

export class TermController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = TermQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        academicYearId: req.query.academicYearId,
        isCurrent: req.query.isCurrent,
      });

      const result = await termService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Terms retrieved',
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
      const id = termIdSchema.parse(req.params.id);

      const term = await termService.findById(schoolId, id);

      if (!term) {
        throw new AppError(404, 'Term not found');
      }

      res.json({
        success: true,
        message: 'Term retrieved',
        data: term,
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

      const data = CreateTermDto.parse(req.body);

      const term = await termService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Term created',
        data: term,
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
      const id = termIdSchema.parse(req.params.id);

      const data = UpdateTermDto.parse(req.body);

      const term = await termService.update(schoolId, id, data, actorId, ip);

      if (!term) {
        throw new AppError(404, 'Term not found');
      }

      res.json({
        success: true,
        message: 'Term updated',
        data: term,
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
      const id = termIdSchema.parse(req.params.id);

      const deleted = await termService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Term not found');
      }

      res.json({
        success: true,
        message: 'Term deleted',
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
      const id = termIdSchema.parse(req.params.id);

      const term = await termService.setCurrent(schoolId, id, actorId, ip);

      if (!term) {
        throw new AppError(404, 'Term not found');
      }

      res.json({
        success: true,
        message: 'Term set as current',
        data: term,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const termController = new TermController();