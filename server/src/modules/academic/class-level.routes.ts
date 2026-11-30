import { Router, type Router as ExpressRouter } from 'express';
import { classLevelController } from './class-level.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateClassLevelDto, UpdateClassLevelDto, ClassLevelQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All class level routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/class-levels
 * List class levels with pagination and filters
 * Permission: class_level:read
 */
router.get(
  '/',
  requirePermissions('class_level:read'),
  validate(ClassLevelQueryDto, 'query'),
  classLevelController.findAll
);

/**
 * GET /api/v1/class-levels/:id
 * Get a single class level
 * Permission: class_level:read
 */
router.get(
  '/:id',
  requirePermissions('class_level:read'),
  classLevelController.findById
);

/**
 * POST /api/v1/class-levels
 * Create a new class level
 * Permission: class_level:create
 */
router.post(
  '/',
  requirePermissions('class_level:create'),
  validate(CreateClassLevelDto),
  classLevelController.create
);

/**
 * PATCH /api/v1/class-levels/:id
 * Update class level details
 * Permission: class_level:update
 */
router.patch(
  '/:id',
  requirePermissions('class_level:update'),
  validate(UpdateClassLevelDto),
  classLevelController.update
);

/**
 * DELETE /api/v1/class-levels/:id
 * Soft delete a class level
 * Permission: class_level:delete
 */
router.delete(
  '/:id',
  requirePermissions('class_level:delete'),
  classLevelController.softDelete
);

export { router as classLevelRoutes };