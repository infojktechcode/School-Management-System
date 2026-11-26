import { Router, type Router as ExpressRouter } from 'express';
import { studentController } from './student.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateStudentDto, UpdateStudentDto, StudentQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All student routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/students
 * List students with pagination and filters
 * Permission: student:read
 */
router.get(
  '/',
  requirePermissions('student:read'),
  validate(StudentQueryDto, 'query'),
  studentController.findAll
);

/**
 * GET /api/v1/students/:id
 * Get a single student with full relations
 * Permission: student:read
 */
router.get(
  '/:id',
  requirePermissions('student:read'),
  studentController.findById
);

/**
 * POST /api/v1/students
 * Create a new student
 * Permission: student:create
 */
router.post(
  '/',
  requirePermissions('student:create'),
  validate(CreateStudentDto),
  studentController.create
);

/**
 * PATCH /api/v1/students/:id
 * Update student details
 * Permission: student:update
 */
router.patch(
  '/:id',
  requirePermissions('student:update'),
  validate(UpdateStudentDto),
  studentController.update
);

/**
 * PATCH /api/v1/students/:id/status
 * Update student status (explicit transition)
 * Permission: student:update
 */
router.patch(
  '/:id/status',
  requirePermissions('student:update'),
  studentController.updateStatus
);

/**
 * DELETE /api/v1/students/:id
 * Soft delete a student
 * Permission: student:update
 */
router.delete(
  '/:id',
  requirePermissions('student:update'),
  studentController.softDelete
);

export { router as studentRoutes };