import { Router } from 'express';
import {
  applyTemplate,
  createTemplate,
  deleteTemplate,
  getTemplates,
} from '../controllers/templateController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getTemplates);
router.post('/', createTemplate);
router.post('/:id/apply', applyTemplate);
router.delete('/:id', deleteTemplate);

export default router;
