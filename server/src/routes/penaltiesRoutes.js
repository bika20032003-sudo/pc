import express from 'express';
import { getPenalties, createPenalty, deletePenalty, toggleApplied } from '../controllers/penaltiesController.js';
import { authenticateToken, requireSectionAccess } from '../middleware/authMiddleware.js';

const router = express.Router();

// GET all penalties (authenticated: penalties or force badge reader)
router.get('/', authenticateToken, requireSectionAccess('penalties', 'force'), getPenalties);

// POST create penalty (authenticated)
router.post('/', authenticateToken, requireSectionAccess('penalties'), createPenalty);

// DELETE penalty (authenticated section access)
router.delete('/:id', authenticateToken, requireSectionAccess('penalties'), deletePenalty);

// POST toggle penalty applied status (authenticated)
router.post('/:id/toggle-applied', authenticateToken, requireSectionAccess('penalties'), toggleApplied);

export default router;
