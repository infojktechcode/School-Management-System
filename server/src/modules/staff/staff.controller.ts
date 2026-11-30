import { Request, Response, NextFunction } from 'express';
import { staffService } from './staff.service.js';
import { CreateStaffDto, UpdateStaffDto, StaffQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const staffIdSchema = z.string().uuid();

export class StaffController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = StaffQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        departmentId: req.query.departmentId,
        employmentType: req.query.employmentType,
        isActive: req.query.isActive,
      });

      const result = await staffService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Staff members retrieved',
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
      const id = staffIdSchema.parse(req.params.id);

      const staff = await staffService.findById(schoolId, id);

      if (!staff) {
        throw new AppError(404, 'Staff member not found');
      }

      res.json({
        success: true,
        message: 'Staff member retrieved',
        data: staff,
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

      const data = CreateStaffDto.parse(req.body);

      const staff = await staffService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Staff member created',
        data: staff,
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
      const id = staffIdSchema.parse(req.params.id);

      const data = UpdateStaffDto.parse(req.body);

      const staff = await staffService.update(schoolId, id, data, actorId, ip);

      if (!staff) {
        throw new AppError(404, 'Staff member not found');
      }

      res.json({
        success: true,
        message: 'Staff member updated',
        data: staff,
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
      const id = staffIdSchema.parse(req.params.id);

      const deleted = await staffService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Staff member not found');
      }

      res.json({
        success: true,
        message: 'Staff member deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const staffController = new StaffController();