import { Router, type Router as ExpressRouter } from 'express';
import { guardianController } from './guardian.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateGuardianDto, UpdateGuardianDto, GuardianQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();

router.use(authenticate);
router.use(requireTenant);

router.get(
  '/students/:studentId/guardians',
  requirePermissions('student:read'),
  validate(GuardianQueryDto, 'query'),
  guardianController.findAll
);

router.get(
  '/guardians/:id',
  requirePermissions('student:read'),
  guardianController.findById
);

router.post(
  '/students/:studentId/guardians',
  requirePermissions('student:create'),
  validate(CreateGuardianDto),
  guardianController.create
);

router.patch(
  '/guardians/:id',
  requirePermissions('student:update'),
  validate(UpdateGuardianDto),
  guardianController.update
);

router.delete(
  '/guardians/:id',
  requirePermissions('student:update'),
  guardianController.delete
);

export { router as guardianRoutes };