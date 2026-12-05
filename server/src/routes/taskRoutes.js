import { Router } from 'express';
import {
  bulkImportTasks,
  createTask,
  deleteTask,
  getTaskAnalytics,
  getTasks,
  rolloverTasks,
  updateTask,
} from '../controllers/taskController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getTasks);
router.get('/analytics', getTaskAnalytics);
router.post('/', createTask);
router.post('/bulk', bulkImportTasks);
router.post('/rollover', rolloverTasks);
router.patch('/:id', updateTask);
router.delete('/:id', deleteTask);

export default router;
