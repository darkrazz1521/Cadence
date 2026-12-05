import { Router } from 'express';
import {
  disconnectGoogle,
  getGoogleAuthUrl,
  getGoogleEvents,
  getGoogleStatus,
  googleAuthCallback,
} from '../controllers/googleCalendarController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/callback', googleAuthCallback);

router.use(authMiddleware);
router.get('/status', getGoogleStatus);
router.get('/auth-url', getGoogleAuthUrl);
router.post('/disconnect', disconnectGoogle);
router.get('/events', getGoogleEvents);

export default router;
