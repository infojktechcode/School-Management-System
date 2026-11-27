import { Request, Response, NextFunction } from 'express';
import { staffAttendanceService } from './staff-attendance.service.js';
import {
  CreateStaffAttendanceDto,
  BulkStaffAttendanceDto,
  UpdateStaffAttendanceDto,
  StaffAttendanceQueryDto,
} from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const idSchema = z.string().uuid();

export class StaffAttendanceController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const query = StaffAttendanceQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        staffId: req.query.staffId,
        status: req.query.status,
        from: req.query.from,
        to: req.query.to,
      });
      const result = await staffAttendanceService.findAll(req.schoolId!, query);
      res.json({
        success: true,
        message: 'Staff attendance retrieved',
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const record = await staffAttendanceService.findById(req.schoolId!, idSchema.parse(req.params.id));
      if (!record) throw new AppError(404, 'Staff attendance record not found');
      res.json({ success: true, message: 'Staff attendance record retrieved', data: record });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = CreateStaffAttendanceDto.parse(req.body);
      const record = await staffAttendanceService.create(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({ success: true, message: 'Staff attendance recorded', data: record });
    } catch (error) {
      next(error);
    }
  }

  async createBulk(req: Request, res: Response, next: NextFunction) {
    try {
      const data = BulkStaffAttendanceDto.parse(req.body);
      const records = await staffAttendanceService.createBulk(req.schoolId!, data, req.user!.id, req.ip);
      res.status(201).json({
        success: true,
        message: `${records.length} staff attendance records created`,
        data: records,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = UpdateStaffAttendanceDto.parse(req.body);
      const record = await staffAttendanceService.update(
        req.schoolId!,
        idSchema.parse(req.params.id),
        data,
        req.user!.id,
        req.ip,
      );
      if (!record) throw new AppError(404, 'Staff attendance record not found');
      res.json({ success: true, message: 'Staff attendance record updated', data: record });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await staffAttendanceService.softDelete(
        req.schoolId!,
        idSchema.parse(req.params.id),
        req.user!.id,
        req.ip,
      );
      if (!deleted) throw new AppError(404, 'Staff attendance record not found');
      res.json({ success: true, message: 'Staff attendance record deleted', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const staffAttendanceController = new StaffAttendanceController();