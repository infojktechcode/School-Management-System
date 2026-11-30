import { Router, type Router as ExpressRouter } from 'express';
import { timetableEntryController } from './timetable-entry.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateTimetableEntryDto, UpdateTimetableEntryDto, TimetableEntryQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All timetable entry routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/timetable-entries
 * Permission: timetable_entry:read
 */
router.get(
  '/',
  requirePermissions('timetable_entry:read'),
  validate(TimetableEntryQueryDto, 'query'),
  timetableEntryController.findAll
);

/**
 * GET /api/v1/timetable-entries/:id
 * Permission: timetable_entry:read
 */
router.get(
  '/:id',
  requirePermissions('timetable_entry:read'),
  timetableEntryController.findById
);

/**
 * POST /api/v1/timetable-entries
 * Permission: timetable_entry:create
 */
router.post(
  '/',
  requirePermissions('timetable_entry:create'),
  validate(CreateTimetableEntryDto),
  timetableEntryController.create
);

/**
 * PATCH /api/v1/timetable-entries/:id
 * Permission: timetable_entry:update
 */
router.patch(
  '/:id',
  requirePermissions('timetable_entry:update'),
  validate(UpdateTimetableEntryDto),
  timetableEntryController.update
);

/**
 * DELETE /api/v1/timetable-entries/:id
 * Permission: timetable_entry:delete
 */
router.delete(
  '/:id',
  requirePermissions('timetable_entry:delete'),
  timetableEntryController.softDelete
);

export { router as timetableEntryRoutes };