import { Router, type Router as ExpressRouter } from 'express';
import { enrollmentController } from './enrollment.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import {
  CreateEnrollmentDto,
  UpdateEnrollmentDto,
  EnrollmentQueryDto,
  PromoteStudentDto,
  TransferStudentDto,
} from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All enrollment routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/enrollments
 * List enrollments with pagination and filters
 * Permission: student:read
 */
router.get(
  '/',
  requirePermissions('student:read'),
  validate(EnrollmentQueryDto, 'query'),
  enrollmentController.findAll
);

/**
 * GET /api/v1/enrollments/:id
 * Get a single enrollment with relations
 * Permission: student:read
 */
router.get(
  '/:id',
  requirePermissions('student:read'),
  enrollmentController.findById
);

/**
 * POST /api/v1/enrollments
 * Enroll a student for an academic year
 * Permission: student:create
 */
router.post(
  '/',
  requirePermissions('student:create'),
  validate(CreateEnrollmentDto),
  enrollmentController.create
);

/**
 * PATCH /api/v1/enrollments/:id
 * Update enrollment details (e.g., stream change within same year)
 * Permission: student:update
 */
router.patch(
  '/:id',
  requirePermissions('student:update'),
  validate(UpdateEnrollmentDto),
  enrollmentController.update
);

/**
 * POST /api/v1/enrollments/promote
 * Promote a student to the next academic year/class
 * Creates new enrollment record, marks previous as PROMOTED
 * Permission: student:update
 */
router.post(
  '/promote',
  requirePermissions('student:update'),
  validate(PromoteStudentDto),
  enrollmentController.promote
);

/**
 * POST /api/v1/enrollments/transfer
 * Transfer a student mid-year (stream/class change)
 * Creates new enrollment record with TRANSFERRED status, preserves history
 * Permission: student:update
 */
router.post(
  '/transfer',
  requirePermissions('student:update'),
  validate(TransferStudentDto),
  enrollmentController.transfer
);

export { router as enrollmentRoutes };