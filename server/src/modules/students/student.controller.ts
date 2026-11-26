import { Request, Response, NextFunction } from 'express';
import { studentService } from './student.service.js';
import { CreateStudentDto, UpdateStudentDto, StudentQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';
import { StudentStatus } from '@prisma/client';

const studentIdSchema = z.string().uuid();

export class StudentController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = StudentQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        status: req.query.status,
        classLevelId: req.query.classLevelId,
        gender: req.query.gender,
      });

      const result = await studentService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Students retrieved',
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
      const id = studentIdSchema.parse(req.params.id);

      const student = await studentService.findById(schoolId, id);

      if (!student) {
        throw new AppError(404, 'Student not found');
      }

      res.json({
        success: true,
        message: 'Student retrieved',
        data: student,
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

      const data = CreateStudentDto.parse(req.body);

      const student = await studentService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Student created',
        data: student,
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
      const id = studentIdSchema.parse(req.params.id);

      const data = UpdateStudentDto.parse(req.body);

      const student = await studentService.update(schoolId, id, data, actorId, ip);

      if (!student) {
        throw new AppError(404, 'Student not found');
      }

      res.json({
        success: true,
        message: 'Student updated',
        data: student,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const actorId = req.user!.id;
      const ip = req.ip;
      const id = studentIdSchema.parse(req.params.id);

      const statusSchema = z.object({
        status: z.nativeEnum(StudentStatus),
      });

      const { status } = statusSchema.parse(req.body);

      const student = await studentService.updateStatus(schoolId, id, status, actorId, ip);

      if (!student) {
        throw new AppError(404, 'Student not found');
      }

      res.json({
        success: true,
        message: 'Student status updated',
        data: student,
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
      const id = studentIdSchema.parse(req.params.id);

      const deleted = await studentService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Student not found');
      }

      res.json({
        success: true,
        message: 'Student deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const studentController = new StudentController();