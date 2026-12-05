import { Router } from 'express';
import {
  bulkImportTasks,
  createTask,
  deleteTask,
  getTasks,
  updateTask,
} from '../controllers/taskController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getTasks);
router.post('/', createTask);
router.post('/bulk', bulkImportTasks);
router.patch('/:id', updateTask);
router.delete('/:id', deleteTask);

export default router;
