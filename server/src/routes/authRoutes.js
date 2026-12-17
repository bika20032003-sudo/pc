import { Router } from 'express';
import { login, logout, getProfile, getSystemStatus } from '../controllers/authController.js';
import { authenticateToken, requireActiveDbUser } from '../middleware/authMiddleware.js';
import { loginLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.post('/login', loginLimiter, login);
router.post('/logout', authenticateToken, requireActiveDbUser, logout);
router.get('/me', authenticateToken, getProfile);
router.get('/status', getSystemStatus);

export default router;
