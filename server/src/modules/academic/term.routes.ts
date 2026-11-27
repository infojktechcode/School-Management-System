import { Router, type Router as ExpressRouter } from 'express';
import { termController } from './term.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateTermDto, UpdateTermDto, TermQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All term routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/terms
 * List terms with pagination and filters
 * Permission: term:read
 */
router.get(
  '/',
  requirePermissions('term:read'),
  validate(TermQueryDto, 'query'),
  termController.findAll
);

/**
 * GET /api/v1/terms/:id
 * Get a single term
 * Permission: term:read
 */
router.get(
  '/:id',
  requirePermissions('term:read'),
  termController.findById
);

/**
 * POST /api/v1/terms
 * Create a new term
 * Permission: term:create
 */
router.post(
  '/',
  requirePermissions('term:create'),
  validate(CreateTermDto),
  termController.create
);

/**
 * PATCH /api/v1/terms/:id
 * Update term details
 * Permission: term:update
 */
router.patch(
  '/:id',
  requirePermissions('term:update'),
  validate(UpdateTermDto),
  termController.update
);

/**
 * DELETE /api/v1/terms/:id
 * Soft delete a term
 * Permission: term:delete
 */
router.delete(
  '/:id',
  requirePermissions('term:delete'),
  termController.softDelete
);

/**
 * PATCH /api/v1/terms/:id/set-current
 * Set term as current (unsets others in same academic year)
 * Permission: term:update
 */
router.patch(
  '/:id/set-current',
  requirePermissions('term:update'),
  termController.setCurrent
);

export { router as termRoutes };