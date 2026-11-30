import { Router, type Router as ExpressRouter } from 'express';
import { staffController } from './staff.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateStaffDto, UpdateStaffDto, StaffQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All staff routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/staff
 * List staff members with pagination and filters
 * Permission: staff:read
 */
router.get(
  '/',
  requirePermissions('staff:read'),
  validate(StaffQueryDto, 'query'),
  staffController.findAll
);

/**
 * GET /api/v1/staff/:id
 * Get a single staff member with full relations
 * Permission: staff:read
 */
router.get(
  '/:id',
  requirePermissions('staff:read'),
  staffController.findById
);

/**
 * POST /api/v1/staff
 * Create a new staff member
 * Permission: staff:create
 */
router.post(
  '/',
  requirePermissions('staff:create'),
  validate(CreateStaffDto),
  staffController.create
);

/**
 * PATCH /api/v1/staff/:id
 * Update staff member details
 * Permission: staff:update
 */
router.patch(
  '/:id',
  requirePermissions('staff:update'),
  validate(UpdateStaffDto),
  staffController.update
);

/**
 * DELETE /api/v1/staff/:id
 * Soft delete a staff member
 * Permission: staff:update
 */
router.delete(
  '/:id',
  requirePermissions('staff:update'),
  staffController.softDelete
);

export { router as staffRoutes };