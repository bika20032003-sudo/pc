import express from 'express';
import {
  getDirectorNotifications,
  markDirectorNotificationsRead,
  getMonitoringOverview
} from '../controllers/monitoringController.js';
import { authenticateToken, requireDirectorOrEngineer, requireEngineerOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/notifications', authenticateToken, requireDirectorOrEngineer, getDirectorNotifications);
router.post('/notifications/read', authenticateToken, requireDirectorOrEngineer, markDirectorNotificationsRead);
router.get('/overview', authenticateToken, requireEngineerOnly, getMonitoringOverview);

export default router;
