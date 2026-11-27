import { Router, type Router as ExpressRouter } from 'express';
import { streamController } from './stream.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateStreamDto, UpdateStreamDto, StreamQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

// All stream routes require authentication and tenant context
router.use(authenticate);
router.use(requireTenant);

/**
 * GET /api/v1/streams
 * List streams with pagination and filters
 * Permission: stream:read
 */
router.get(
  '/',
  requirePermissions('stream:read'),
  validate(StreamQueryDto, 'query'),
  streamController.findAll
);

/**
 * GET /api/v1/streams/:id
 * Get a single stream
 * Permission: stream:read
 */
router.get(
  '/:id',
  requirePermissions('stream:read'),
  streamController.findById
);

/**
 * POST /api/v1/streams
 * Create a new stream
 * Permission: stream:create
 */
router.post(
  '/',
  requirePermissions('stream:create'),
  validate(CreateStreamDto),
  streamController.create
);

/**
 * PATCH /api/v1/streams/:id
 * Update stream details
 * Permission: stream:update
 */
router.patch(
  '/:id',
  requirePermissions('stream:update'),
  validate(UpdateStreamDto),
  streamController.update
);

/**
 * DELETE /api/v1/streams/:id
 * Soft delete a stream
 * Permission: stream:delete
 */
router.delete(
  '/:id',
  requirePermissions('stream:delete'),
  streamController.softDelete
);

export { router as streamRoutes };