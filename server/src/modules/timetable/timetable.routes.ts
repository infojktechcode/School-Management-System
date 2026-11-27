import { Router, type Router as ExpressRouter } from 'express';
import { timetableController } from './timetable.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateTimetableDto, UpdateTimetableDto, TimetableQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All timetable routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/timetables
 * Permission: timetable:read
 */
router.get(
  '/',
  requirePermissions('timetable:read'),
  validate(TimetableQueryDto, 'query'),
  timetableController.findAll
);

/**
 * GET /api/v1/timetables/:id
 * Permission: timetable:read
 */
router.get(
  '/:id',
  requirePermissions('timetable:read'),
  timetableController.findById
);

/**
 * POST /api/v1/timetables
 * Permission: timetable:create
 */
router.post(
  '/',
  requirePermissions('timetable:create'),
  validate(CreateTimetableDto),
  timetableController.create
);

/**
 * PATCH /api/v1/timetables/:id
 * Permission: timetable:update
 */
router.patch(
  '/:id',
  requirePermissions('timetable:update'),
  validate(UpdateTimetableDto),
  timetableController.update
);

/**
 * DELETE /api/v1/timetables/:id
 * Permission: timetable:delete
 */
router.delete(
  '/:id',
  requirePermissions('timetable:delete'),
  timetableController.softDelete
);

export { router as timetableRoutes };