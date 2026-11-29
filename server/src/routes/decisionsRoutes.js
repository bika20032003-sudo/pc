import express from 'express';
import {
  getDecisions,
  getDecisionById,
  createDecision,
  updateDecision,
  deleteDecision
} from '../controllers/decisionsController.js';
import { authenticateToken, requireSectionAccess } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authenticateToken, requireSectionAccess('decisions'), getDecisions);
router.get('/:id', authenticateToken, requireSectionAccess('decisions'), getDecisionById);
router.post('/', authenticateToken, requireSectionAccess('decisions'), createDecision);
router.put('/:id', authenticateToken, requireSectionAccess('decisions'), updateDecision);
router.delete('/:id', authenticateToken, requireSectionAccess('decisions'), deleteDecision);

export default router;
