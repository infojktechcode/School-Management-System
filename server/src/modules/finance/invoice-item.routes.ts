import { Router, type Router as ExpressRouter } from 'express';
import { invoiceItemController } from './invoice-item.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateInvoiceItemDto, UpdateInvoiceItemDto, InvoiceItemQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('invoice_item:read'), validate(InvoiceItemQueryDto, 'query'), invoiceItemController.findAll);
router.post('/', requirePermissions('invoice_item:create'), validate(CreateInvoiceItemDto), invoiceItemController.create);
router.patch('/:id', requirePermissions('invoice_item:update'), validate(UpdateInvoiceItemDto), invoiceItemController.update);
router.delete('/:id', requirePermissions('invoice_item:delete'), invoiceItemController.softDelete);

export { router as invoiceItemRoutes };
