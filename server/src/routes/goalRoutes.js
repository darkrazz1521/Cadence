import { Router } from 'express';
import { getGoals, updateGoals } from '../controllers/goalController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getGoals);
router.put('/', updateGoals);

export default router;
