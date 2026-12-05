import { Router } from 'express';
import { getReflections, upsertReflection } from '../controllers/reflectionController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getReflections);
router.put('/:dateKey', upsertReflection);

export default router;
