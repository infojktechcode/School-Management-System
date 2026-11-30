import { Router, type Router as ExpressRouter } from 'express';
import { reportCardController } from './report-card.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import {
  CreateReportCardDto,
  UpdateReportCardDto,
  ReportCardQueryDto,
  GenerateReportCardsDto,
  PublishReportCardDto,
} from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('report_card:read'), validate(ReportCardQueryDto, 'query'), reportCardController.findAll);
router.get('/:id', requirePermissions('report_card:read'), reportCardController.findById);
router.post('/', requirePermissions('report_card:create'), validate(CreateReportCardDto), reportCardController.create);
router.post('/generate', requirePermissions('report_card:generate'), validate(GenerateReportCardsDto), reportCardController.generate);
router.patch('/:id', requirePermissions('report_card:update'), validate(UpdateReportCardDto), reportCardController.update);
router.patch('/:id/publish', requirePermissions('report_card:publish'), validate(PublishReportCardDto), reportCardController.publish);
router.delete('/:id', requirePermissions('report_card:delete'), reportCardController.softDelete);

export { router as reportCardRoutes };