import express from 'express';
import {
  getDirectorNotifications,
  markDirectorNotificationsRead,
  getMonitoringOverview
} from '../controllers/monitoringController.js';
import { authenticateToken, requireDirectorOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/notifications', authenticateToken, requireDirectorOnly, getDirectorNotifications);
router.post('/notifications/read', authenticateToken, requireDirectorOnly, markDirectorNotificationsRead);
router.get('/overview', authenticateToken, requireDirectorOnly, getMonitoringOverview);

export default router;
