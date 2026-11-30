import { Router, type Router as ExpressRouter } from 'express';
import { invoiceController } from './invoice.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateInvoiceDto, UpdateInvoiceDto, InvoiceQueryDto, GenerateInvoicesDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('invoice:read'), validate(InvoiceQueryDto, 'query'), invoiceController.findAll);
// /generate must be declared before /:id so it is not matched as an id.
router.post('/generate', requirePermissions('invoice:generate'), validate(GenerateInvoicesDto), invoiceController.generate);
router.get('/:id', requirePermissions('invoice:read'), invoiceController.findById);
router.post('/', requirePermissions('invoice:create'), validate(CreateInvoiceDto), invoiceController.create);
router.patch('/:id', requirePermissions('invoice:update'), validate(UpdateInvoiceDto), invoiceController.update);
router.delete('/:id', requirePermissions('invoice:delete'), invoiceController.softDelete);

export { router as invoiceRoutes };
