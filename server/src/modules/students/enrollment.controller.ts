import { Request, Response, NextFunction } from 'express';
import { enrollmentService } from './enrollment.service.js';
import {
  CreateEnrollmentDto,
  UpdateEnrollmentDto,
  EnrollmentQueryDto,
  PromoteStudentDto,
  TransferStudentDto,
} from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';
import { EnrollmentStatus } from '@prisma/client';

const uuidSchema = z.string().uuid();

export class EnrollmentController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = EnrollmentQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        studentId: req.query.studentId,
        classLevelId: req.query.classLevelId,
        streamId: req.query.streamId,
        academicYearId: req.query.academicYearId,
        termId: req.query.termId,
        status: req.query.status,
      });

      const result = await enrollmentService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Enrollments retrieved',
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
      const id = uuidSchema.parse(req.params.id);

      const enrollment = await enrollmentService.findById(schoolId, id);

      if (!enrollment) {
        throw new AppError(404, 'Enrollment not found');
      }

      res.json({
        success: true,
        message: 'Enrollment retrieved',
        data: enrollment,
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

      const data = CreateEnrollmentDto.parse(req.body);

      const enrollment = await enrollmentService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Student enrolled',
        data: enrollment,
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
      const id = uuidSchema.parse(req.params.id);

      const data = UpdateEnrollmentDto.parse(req.body);

      const enrollment = await enrollmentService.update(schoolId, id, data, actorId, ip);

      if (!enrollment) {
        throw new AppError(404, 'Enrollment not found');
      }

      res.json({
        success: true,
        message: 'Enrollment updated',
        data: enrollment,
      });
    } catch (error) {
      next(error);
    }
  }

  async promote(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;

      const data = PromoteStudentDto.parse(req.body);

      const enrollment = await enrollmentService.promoteStudent(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Student promoted to new academic year',
        data: enrollment,
      });
    } catch (error) {
      next(error);
    }
  }

  async transfer(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;

      const data = TransferStudentDto.parse(req.body);

      const enrollment = await enrollmentService.transferStudent(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Student transferred',
        data: enrollment,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const enrollmentController = new EnrollmentController();