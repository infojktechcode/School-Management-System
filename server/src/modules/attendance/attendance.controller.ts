import { Request, Response, NextFunction } from 'express';
import { attendanceService } from './attendance.service.js';
import {
  CreateAttendanceDto,
  BulkAttendanceDto,
  UpdateAttendanceDto,
  AttendanceQueryDto,
} from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const attendanceIdSchema = z.string().uuid();

export class AttendanceController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = AttendanceQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        studentId: req.query.studentId,
        classLevelId: req.query.classLevelId,
        termId: req.query.termId,
        status: req.query.status,
        from: req.query.from,
        to: req.query.to,
      });

      const result = await attendanceService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Attendance records retrieved',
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
      const id = attendanceIdSchema.parse(req.params.id);

      const attendance = await attendanceService.findById(schoolId, id);
      if (!attendance) throw new AppError(404, 'Attendance record not found');

      res.json({ success: true, message: 'Attendance record retrieved', data: attendance });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const data = CreateAttendanceDto.parse(req.body);

      const attendance = await attendanceService.create(schoolId, data, actorId, ip);
      res.status(201).json({ success: true, message: 'Attendance recorded', data: attendance });
    } catch (error) {
      next(error);
    }
  }

  async createBulk(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const data = BulkAttendanceDto.parse(req.body);

      const records = await attendanceService.createBulk(schoolId, data, actorId, ip);
      res.status(201).json({
        success: true,
        message: `${records.length} attendance records created`,
        data: records,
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
      const id = attendanceIdSchema.parse(req.params.id);
      const data = UpdateAttendanceDto.parse(req.body);

      const attendance = await attendanceService.update(schoolId, id, data, actorId, ip);
      if (!attendance) throw new AppError(404, 'Attendance record not found');

      res.json({ success: true, message: 'Attendance record updated', data: attendance });
    } catch (error) {
      next(error);
    }
  }

  async softDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const id = attendanceIdSchema.parse(req.params.id);

      const deleted = await attendanceService.softDelete(schoolId, id, actorId, ip);
      if (!deleted) throw new AppError(404, 'Attendance record not found');

      res.json({ success: true, message: 'Attendance record deleted', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const attendanceController = new AttendanceController();