import { Router, type Router as ExpressRouter } from 'express';
import { academicYearController } from './academic-year.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateAcademicYearDto, UpdateAcademicYearDto, AcademicYearQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All academic year routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/academic-years
 * List academic years with pagination and filters
 * Permission: academic_year:read
 */
router.get(
  '/',
  requirePermissions('academic_year:read'),
  validate(AcademicYearQueryDto, 'query'),
  academicYearController.findAll
);

/**
 * GET /api/v1/academic-years/:id
 * Get a single academic year
 * Permission: academic_year:read
 */
router.get(
  '/:id',
  requirePermissions('academic_year:read'),
  academicYearController.findById
);

/**
 * POST /api/v1/academic-years
 * Create a new academic year
 * Permission: academic_year:create
 */
router.post(
  '/',
  requirePermissions('academic_year:create'),
  validate(CreateAcademicYearDto),
  academicYearController.create
);

/**
 * PATCH /api/v1/academic-years/:id
 * Update academic year details
 * Permission: academic_year:update
 */
router.patch(
  '/:id',
  requirePermissions('academic_year:update'),
  validate(UpdateAcademicYearDto),
  academicYearController.update
);

/**
 * DELETE /api/v1/academic-years/:id
 * Soft delete an academic year
 * Permission: academic_year:delete
 */
router.delete(
  '/:id',
  requirePermissions('academic_year:delete'),
  academicYearController.softDelete
);

/**
 * PATCH /api/v1/academic-years/:id/set-current
 * Set academic year as current (unsets others)
 * Permission: academic_year:update
 */
router.patch(
  '/:id/set-current',
  requirePermissions('academic_year:update'),
  academicYearController.setCurrent
);

export { router as academicYearRoutes };