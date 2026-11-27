import { Router, type Router as ExpressRouter } from 'express';
import { attendanceController } from './attendance.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import {
  CreateAttendanceDto,
  BulkAttendanceDto,
  UpdateAttendanceDto,
  AttendanceQueryDto,
} from '@school-mgmt/shared';

const router: ExpressRouter = Router();

router.use(authenticate);
router.use(requireTenant);

/** GET /api/v1/attendance — list with filters. Permission: attendance:read */
router.get(
  '/',
  requirePermissions('attendance:read'),
  validate(AttendanceQueryDto, 'query'),
  attendanceController.findAll,
);

/** GET /api/v1/attendance/:id. Permission: attendance:read */
router.get(
  '/:id',
  requirePermissions('attendance:read'),
  attendanceController.findById,
);

/** POST /api/v1/attendance — record one student. Permission: attendance:create */
router.post(
  '/',
  requirePermissions('attendance:create'),
  validate(CreateAttendanceDto),
  attendanceController.create,
);

/** POST /api/v1/attendance/bulk — record a whole class. Permission: attendance:bulk_create */
router.post(
  '/bulk',
  requirePermissions('attendance:bulk_create'),
  validate(BulkAttendanceDto),
  attendanceController.createBulk,
);

/** PATCH /api/v1/attendance/:id — correct a record. Permission: attendance:update */
router.patch(
  '/:id',
  requirePermissions('attendance:update'),
  validate(UpdateAttendanceDto),
  attendanceController.update,
);

/** DELETE /api/v1/attendance/:id — soft delete. Permission: attendance:delete */
router.delete(
  '/:id',
  requirePermissions('attendance:delete'),
  attendanceController.softDelete,
);

export { router as attendanceRoutes };