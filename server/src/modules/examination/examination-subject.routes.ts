import { Router, type Router as ExpressRouter } from 'express';
import { examinationSubjectController } from './examination-subject.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import {
  CreateExaminationSubjectDto,
  UpdateExaminationSubjectDto,
  ExaminationSubjectQueryDto,
} from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('examination_subject:read'), validate(ExaminationSubjectQueryDto, 'query'), examinationSubjectController.findAll);
router.get('/:id', requirePermissions('examination_subject:read'), examinationSubjectController.findById);
router.post('/', requirePermissions('examination_subject:create'), validate(CreateExaminationSubjectDto), examinationSubjectController.create);
router.patch('/:id', requirePermissions('examination_subject:update'), validate(UpdateExaminationSubjectDto), examinationSubjectController.update);
router.delete('/:id', requirePermissions('examination_subject:delete'), examinationSubjectController.softDelete);

export { router as examinationSubjectRoutes };