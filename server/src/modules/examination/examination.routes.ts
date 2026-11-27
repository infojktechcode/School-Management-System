import { Router, type Router as ExpressRouter } from 'express';
import { examinationController } from './examination.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateExaminationDto, UpdateExaminationDto, ExaminationQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('examination:read'), validate(ExaminationQueryDto, 'query'), examinationController.findAll);
router.get('/:id', requirePermissions('examination:read'), examinationController.findById);
router.post('/', requirePermissions('examination:create'), validate(CreateExaminationDto), examinationController.create);
router.patch('/:id', requirePermissions('examination:update'), validate(UpdateExaminationDto), examinationController.update);
router.patch('/:id/publish', requirePermissions('examination:update'), examinationController.setPublished);
router.delete('/:id', requirePermissions('examination:delete'), examinationController.softDelete);

export { router as examinationRoutes };