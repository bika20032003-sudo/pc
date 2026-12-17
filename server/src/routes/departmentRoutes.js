import express from 'express';
import {
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment
} from '../controllers/departmentController.js';
import { authenticateToken, requireSectionAccess } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authenticateToken, requireSectionAccess('departments', 'force', 'clinic', 'decisions', 'penalties', 'referred', 'mail'), getDepartments);
router.post('/', authenticateToken, requireSectionAccess('departments'), createDepartment);
router.put('/:id', authenticateToken, requireSectionAccess('departments'), updateDepartment);
router.delete('/:id', authenticateToken, requireSectionAccess('departments'), deleteDepartment);

export default router;
