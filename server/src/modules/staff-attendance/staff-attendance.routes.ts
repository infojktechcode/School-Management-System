import { Router, type Router as ExpressRouter } from 'express';
import { staffAttendanceController } from './staff-attendance.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import {
  CreateStaffAttendanceDto,
  BulkStaffAttendanceDto,
  UpdateStaffAttendanceDto,
  StaffAttendanceQueryDto,
} from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get(
  '/',
  requirePermissions('staff_attendance:read'),
  validate(StaffAttendanceQueryDto, 'query'),
  staffAttendanceController.findAll,
);

router.get(
  '/:id',
  requirePermissions('staff_attendance:read'),
  staffAttendanceController.findById,
);

router.post(
  '/',
  requirePermissions('staff_attendance:create'),
  validate(CreateStaffAttendanceDto),
  staffAttendanceController.create,
);

router.post(
  '/bulk',
  requirePermissions('staff_attendance:bulk_create'),
  validate(BulkStaffAttendanceDto),
  staffAttendanceController.createBulk,
);

router.patch(
  '/:id',
  requirePermissions('staff_attendance:update'),
  validate(UpdateStaffAttendanceDto),
  staffAttendanceController.update,
);

router.delete(
  '/:id',
  requirePermissions('staff_attendance:delete'),
  staffAttendanceController.softDelete,
);

export { router as staffAttendanceRoutes };