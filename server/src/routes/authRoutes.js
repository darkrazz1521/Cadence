import { Router } from 'express';
import {
  changePassword,
  deleteAccount,
  getMe,
  login,
  logout,
  register,
} from '../controllers/authController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', authMiddleware, logout);
router.get('/me', authMiddleware, getMe);
router.patch('/password', authMiddleware, changePassword);
router.delete('/account', authMiddleware, deleteAccount);

export default router;
