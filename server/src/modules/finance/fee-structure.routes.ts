import { Router, type Router as ExpressRouter } from 'express';
import { feeStructureController } from './fee-structure.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateFeeStructureDto, UpdateFeeStructureDto, FeeStructureQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('fee_structure:read'), validate(FeeStructureQueryDto, 'query'), feeStructureController.findAll);
router.get('/:id', requirePermissions('fee_structure:read'), feeStructureController.findById);
router.post('/', requirePermissions('fee_structure:create'), validate(CreateFeeStructureDto), feeStructureController.create);
router.patch('/:id', requirePermissions('fee_structure:update'), validate(UpdateFeeStructureDto), feeStructureController.update);
router.delete('/:id', requirePermissions('fee_structure:delete'), feeStructureController.softDelete);

export { router as feeStructureRoutes };
