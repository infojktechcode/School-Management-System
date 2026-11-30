import { Request, Response, NextFunction } from 'express';
import { guardianService } from './guardian.service.js';
import { CreateGuardianDto, UpdateGuardianDto, GuardianQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class GuardianController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const studentId = idSchema.parse(req.params.studentId);
      const query = GuardianQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        relationship: req.query.relationship,
      });

      const result = await guardianService.findAll(schoolId, studentId, query);

      res.json({
        success: true,
        message: 'Guardians retrieved',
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
      const guardianId = idSchema.parse(req.params.id);

      const guardian = await guardianService.findById(schoolId, guardianId);

      if (!guardian) {
        throw new AppError(404, 'Guardian not found');
      }

      res.json({
        success: true,
        message: 'Guardian retrieved',
        data: guardian,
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
      const studentId = idSchema.parse(req.params.studentId);

      const data = CreateGuardianDto.parse(req.body);

      const guardian = await guardianService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Guardian created',
        data: guardian,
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
      const guardianId = idSchema.parse(req.params.id);

      const data = UpdateGuardianDto.parse(req.body);

      const guardian = await guardianService.update(schoolId, guardianId, data, actorId, ip);

      if (!guardian) {
        throw new AppError(404, 'Guardian not found');
      }

      res.json({
        success: true,
        message: 'Guardian updated',
        data: guardian,
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const guardianId = idSchema.parse(req.params.id);

      const deleted = await guardianService.delete(schoolId, guardianId, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Guardian not found');
      }

      res.json({
        success: true,
        message: 'Guardian deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const guardianController = new GuardianController();