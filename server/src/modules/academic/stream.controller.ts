import { Request, Response, NextFunction } from 'express';
import { streamService } from './stream.service.js';
import { CreateStreamDto, UpdateStreamDto, StreamQueryDto } from '@school-mgmt/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { z } from 'zod';

const streamIdSchema = z.string().uuid();

export class StreamController {
  async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const schoolId = req.schoolId!;
      const query = StreamQueryDto.parse({
        page: req.query.page,
        limit: req.query.limit,
        search: req.query.search,
        classLevelId: req.query.classLevelId,
        classTeacherId: req.query.classTeacherId,
      });

      const result = await streamService.findAll(schoolId, query);

      res.json({
        success: true,
        message: 'Streams retrieved',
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
      const id = streamIdSchema.parse(req.params.id);

      const stream = await streamService.findById(schoolId, id);

      if (!stream) {
        throw new AppError(404, 'Stream not found');
      }

      res.json({
        success: true,
        message: 'Stream retrieved',
        data: stream,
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

      const data = CreateStreamDto.parse(req.body);

      const stream = await streamService.create(schoolId, data, actorId, ip);

      res.status(201).json({
        success: true,
        message: 'Stream created',
        data: stream,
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
      const id = streamIdSchema.parse(req.params.id);

      const data = UpdateStreamDto.parse(req.body);

      const stream = await streamService.update(schoolId, id, data, actorId, ip);

      if (!stream) {
        throw new AppError(404, 'Stream not found');
      }

      res.json({
        success: true,
        message: 'Stream updated',
        data: stream,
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
      const id = streamIdSchema.parse(req.params.id);

      const deleted = await streamService.softDelete(schoolId, id, actorId, ip);

      if (!deleted) {
        throw new AppError(404, 'Stream not found');
      }

      res.json({
        success: true,
        message: 'Stream deleted',
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const streamController = new StreamController();